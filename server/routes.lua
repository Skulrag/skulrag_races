-- Routes (itinéraires). Legal routes belong to their creator and are only visible to him.
-- Illegal routes are shared between managers and only reachable from the management page.

Routes = {}

local function decodeRoute(row)
    if not row then return nil end
    return {
        id = row.id,
        mode = row.mode,
        owner = row.owner,
        name = row.name,
        validated = row.validated == 1 or row.validated == true,
        start = Utils.decode(row.start_point, nil),
        checkpoints = Utils.decode(row.checkpoints, {}),
        createdAt = tonumber(row.created_at),
        updatedAt = tonumber(row.updated_at),
    }
end
Routes.decode = decodeRoute

function Routes.serialize(route, full)
    local out = {
        id = route.id,
        name = route.name,
        validated = route.validated,
        hasStart = route.start ~= nil,
        checkpointCount = #route.checkpoints,
        isValid = RaceLogic.isRouteValid(route),
        distance = math.floor(RaceLogic.raceDistance(route, 'sprint', 1)),
        updatedAt = route.updatedAt,
    }
    if full then
        out.start = route.start
        out.checkpoints = route.checkpoints
    end
    return out
end

local function canAccess(ctx, mode)
    Access.requireMode(ctx, mode)
    if mode == 'illegal' then
        Access.requireManager(ctx)
    else
        Profiles.require(ctx, 'legal')
    end
end

--- Loads a route the player is allowed to edit / plan, or fails.
function Routes.loadOwned(ctx, mode, id)
    canAccess(ctx, mode)
    id = RaceLogic.toInt(id)
    if not id then Fail('route_not_found') end
    local route = decodeRoute(MySQL.single.await(
        'SELECT * FROM `skulrag_races_routes` WHERE `id` = ? AND `mode` = ?', { id, mode }))
    if not route then Fail('route_not_found') end
    if mode == 'legal' and route.owner ~= ctx.identifier then Fail('route_not_found') end
    return route
end

local function countRoutes(ctx, mode)
    if mode == 'illegal' then
        return MySQL.scalar.await("SELECT COUNT(*) FROM `skulrag_races_routes` WHERE `mode` = 'illegal'") or 0
    end
    return MySQL.scalar.await(
        "SELECT COUNT(*) FROM `skulrag_races_routes` WHERE `mode` = 'legal' AND `owner` = ?", { ctx.identifier }) or 0
end

local function routeLimit(mode)
    return mode == 'illegal' and Config.Routes.maxIllegal or Config.Routes.maxPerPlayer
end

local function insertRoute(ctx, mode, name, start, checkpoints)
    local now = Utils.now()
    return MySQL.insert.await([[
        INSERT INTO `skulrag_races_routes` (`mode`, `owner`, `name`, `start_point`, `checkpoints`, `validated`, `created_at`, `updated_at`)
        VALUES (?, ?, ?, ?, ?, 0, ?, ?)
    ]], { mode, ctx.identifier, name, start and json.encode(start) or nil, json.encode(checkpoints or {}), now, now })
end

--- Persists geometry changes. Any change invalidates the route until it is validated again.
local function saveGeometry(route)
    MySQL.update.await([[
        UPDATE `skulrag_races_routes` SET `start_point` = ?, `checkpoints` = ?, `validated` = 0, `updated_at` = ? WHERE `id` = ?
    ]], { route.start and json.encode(route.start) or nil, json.encode(route.checkpoints), Utils.now(), route.id })
    route.validated = false
    return Routes.serialize(route, true)
end

local function requirePosition(data)
    local pos = RaceLogic.sanitizePosition(data.pos)
    if not pos then Fail('position_invalid') end
    return pos
end

RPC.register('routes:list', function(ctx, data)
    canAccess(ctx, data.mode)
    local rows
    if data.mode == 'illegal' then
        rows = MySQL.query.await(
            "SELECT * FROM `skulrag_races_routes` WHERE `mode` = 'illegal' ORDER BY `updated_at` DESC")
    else
        rows = MySQL.query.await(
            "SELECT * FROM `skulrag_races_routes` WHERE `mode` = 'legal' AND `owner` = ? ORDER BY `updated_at` DESC",
            { ctx.identifier })
    end
    local list = {}
    for _, row in ipairs(rows or {}) do list[#list + 1] = Routes.serialize(decodeRoute(row), false) end
    return { routes = list, limit = routeLimit(data.mode) }
end)

RPC.register('route:get', function(ctx, data)
    return Routes.serialize(Routes.loadOwned(ctx, data.mode, data.id), true)
end)

RPC.register('route:create', function(ctx, data)
    canAccess(ctx, data.mode)
    local name, e = RaceLogic.validateName(data.name, Config.Routes.nameMaxLength)
    if not name then Fail(e) end
    return Utils.withLock('routes:' .. ctx.identifier, function()
        if countRoutes(ctx, data.mode) >= routeLimit(data.mode) then Fail('route_limit') end
        local id = insertRoute(ctx, data.mode, name, nil, {})
        return Routes.serialize(Routes.loadOwned(ctx, data.mode, id), true)
    end)
end)

RPC.register('route:clone', function(ctx, data)
    local original = Routes.loadOwned(ctx, data.mode, data.id)
    local name, e = RaceLogic.validateName(data.name, Config.Routes.nameMaxLength)
    if not name then Fail(e) end
    return Utils.withLock('routes:' .. ctx.identifier, function()
        if countRoutes(ctx, data.mode) >= routeLimit(data.mode) then Fail('route_limit') end
        local id = insertRoute(ctx, data.mode, name, original.start, original.checkpoints)
        return Routes.serialize(Routes.loadOwned(ctx, data.mode, id), true)
    end)
end)

RPC.register('route:delete', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    -- Planned races keep a snapshot of the route, they are not affected.
    MySQL.update.await('DELETE FROM `skulrag_races_routes` WHERE `id` = ?', { route.id })
    return true
end)

RPC.register('route:setStart', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    route.start = requirePosition(data)
    return saveGeometry(route)
end)

RPC.register('route:addCheckpoint', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    if not route.start then Fail('start_required') end
    if #route.checkpoints >= Config.Routes.maxCheckpoints then Fail('checkpoint_limit') end
    route.checkpoints[#route.checkpoints + 1] = requirePosition(data)
    return saveGeometry(route)
end)

RPC.register('route:moveCheckpoint', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    local number = RaceLogic.toInt(data.number)
    if not number or not route.checkpoints[number] then Fail('checkpoint_not_found') end
    route.checkpoints[number] = requirePosition(data)
    return saveGeometry(route)
end)

RPC.register('route:deleteCheckpoints', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    local indexes, e = RaceLogic.normalizeIndexes(data.numbers, #route.checkpoints)
    if not indexes then Fail(e) end
    for _, i in ipairs(indexes) do table.remove(route.checkpoints, i) end
    return saveGeometry(route)
end)

RPC.register('route:validate', function(ctx, data)
    local route = Routes.loadOwned(ctx, data.mode, data.id)
    if not RaceLogic.isRouteValid(route) then Fail('route_incomplete') end
    MySQL.update.await('UPDATE `skulrag_races_routes` SET `validated` = 1, `updated_at` = ? WHERE `id` = ?',
        { Utils.now(), route.id })
    route.validated = true
    return Routes.serialize(route, true)
end)
