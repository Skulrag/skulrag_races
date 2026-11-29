-- Race history (finished races), searchable by route name or participant pseudo, paginated.

local function requireHistoryAccess(ctx, mode)
    Access.requireMode(ctx, mode)
    if mode == 'illegal' and not Access.isManager(ctx.identifier) then
        Profiles.require(ctx, 'illegal')
    end
end

RPC.register('history:list', function(ctx, data)
    requireHistoryAccess(ctx, data.mode)
    local pageSize = Config.History.pageSize
    local page = math.max(1, RaceLogic.toInt(data.page) or 1)
    local search = RaceLogic.trim(type(data.search) == 'string' and data.search or '') or ''
    if #search > 64 then search = search:sub(1, 64) end

    local where, params = "r.`mode` = ? AND r.`status` = 'finished'", { data.mode }
    if search ~= '' then
        local like = '%' .. Utils.escapeLike(search) .. '%'
        where = where .. [[ AND (r.`route_name` LIKE ? OR EXISTS (
            SELECT 1 FROM `skulrag_races_entries` se JOIN `skulrag_races_profiles` sp ON sp.`id` = se.`profile_id`
            WHERE se.`race_id` = r.`id` AND sp.`pseudo` LIKE ?))]]
        params[#params + 1] = like
        params[#params + 1] = like
    end

    local total = MySQL.scalar.await(('SELECT COUNT(*) FROM `skulrag_races_events` r WHERE %s'):format(where), params) or 0
    local pages = math.max(1, math.ceil(total / pageSize))
    if page > pages then page = pages end

    local listParams = { table.unpack(params) }
    listParams[#listParams + 1] = pageSize
    listParams[#listParams + 1] = (page - 1) * pageSize
    local rows = MySQL.query.await(([[
        SELECT r.`id`, r.`route_name`, r.`scheduled_at`, r.`finished_at`, r.`race_type`, r.`laps`, r.`cashprize_total`,
            (SELECT COUNT(*) FROM `skulrag_races_entries` e WHERE e.`race_id` = r.`id`) AS participants,
            (SELECT p.`pseudo` FROM `skulrag_races_entries` e JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
             WHERE e.`race_id` = r.`id` AND e.`position` = 1 LIMIT 1) AS winner
        FROM `skulrag_races_events` r
        WHERE %s
        ORDER BY r.`finished_at` DESC, r.`id` DESC
        LIMIT ? OFFSET ?
    ]]):format(where), listParams) or {}

    local items = {}
    for _, r in ipairs(rows) do
        items[#items + 1] = {
            id = r.id,
            routeName = r.route_name,
            date = tonumber(r.finished_at) or tonumber(r.scheduled_at),
            type = r.race_type,
            laps = r.laps,
            cashprizeTotal = tonumber(r.cashprize_total) or 0,
            participants = tonumber(r.participants) or 0,
            winner = r.winner,
        }
    end
    return { items = items, total = total, page = page, pages = pages, pageSize = pageSize }
end)

RPC.register('history:get', function(ctx, data)
    requireHistoryAccess(ctx, data.mode)
    local id = RaceLogic.toInt(data.raceId)
    local race = id and MySQL.single.await(
        "SELECT * FROM `skulrag_races_events` WHERE `id` = ? AND `mode` = ? AND `status` = 'finished'", { id, data.mode })
    if not race then Fail('race_not_found') end

    local rows = MySQL.query.await([[
        SELECT e.`status`, e.`position`, e.`total_time`, e.`best_lap`, e.`points`, e.`prize`, p.`pseudo`
        FROM `skulrag_races_entries` e JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
        WHERE e.`race_id` = ?
        ORDER BY (e.`position` IS NULL), e.`position` ASC, p.`pseudo` ASC
    ]], { id }) or {}

    local scores = {}
    for _, r in ipairs(rows) do
        scores[#scores + 1] = {
            pseudo = r.pseudo,
            status = r.status,
            position = r.position,
            totalTime = tonumber(r.total_time) or 0,
            bestLap = tonumber(r.best_lap),
            points = tonumber(r.points) or 0,
            prize = tonumber(r.prize) or 0,
        }
    end

    local cashprizes = MySQL.query.await(
        'SELECT `position`, `amount` FROM `skulrag_races_cashprizes` WHERE `race_id` = ? ORDER BY `position`', { id }) or {}

    return {
        id = race.id,
        routeName = race.route_name,
        organizerPseudo = race.organizer_pseudo,
        date = tonumber(race.finished_at) or tonumber(race.scheduled_at),
        scheduledAt = tonumber(race.scheduled_at),
        type = race.race_type,
        laps = race.laps,
        pointsMinPlace = race.points_min_place,
        cashprizeTotal = tonumber(race.cashprize_total) or 0,
        cashprizes = cashprizes,
        scores = scores,
    }
end)
