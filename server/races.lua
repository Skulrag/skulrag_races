-- Races (courses): planning, registrations and the live race runtime.
--
-- Lifecycle: scheduled -> staging (organizer pressed "Démarrer": start marker + GPS for participants)
--            -> running (organizer pressed "Lancer le départ": countdown then GO) -> finished
--            scheduled|staging -> canceled
-- The organizer can end a running race at any time: unfinished participants are DNF (time 0, no points).
--
-- Ghost races: protected by a PIN chosen by the organizer. Until a player enters the PIN, the race is sent
-- to him as a locked placeholder (no route, organizer, date...). Organizer and participants always see it.

Races = {}

local Active = {}  -- [raceId] = runtime state of staging / running races
Races.Active = Active

local EVENT_PREFIX = 'skulrag_races:client:'

local function lockKey(raceId) return 'race:' .. tostring(raceId) end

local function loadRace(id)
    id = RaceLogic.toInt(id)
    if not id then return nil end
    return MySQL.single.await('SELECT * FROM `skulrag_races_events` WHERE `id` = ?', { id })
end

local function loadEntries(raceId)
    return MySQL.query.await([[
        SELECT e.*, p.`pseudo` FROM `skulrag_races_entries` e
        JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
        WHERE e.`race_id` = ? ORDER BY e.`registered_at` ASC, e.`id` ASC
    ]], { raceId }) or {}
end

local function loadCashprizes(raceId)
    return MySQL.query.await(
        'SELECT `position`, `amount` FROM `skulrag_races_cashprizes` WHERE `race_id` = ? ORDER BY `position`',
        { raceId }) or {}
end

local function sendTo(identifier, event, payload)
    local src = Bridge.getSourceFromIdentifier(identifier)
    if src then TriggerClientEvent(EVENT_PREFIX .. event, src, payload) end
    return src
end

local function broadcastChanged()
    TriggerClientEvent(EVENT_PREFIX .. 'racesChanged', -1)
end

local function isGhost(race)
    return race.ghost == 1 or race.ghost == true
end

local function isOrganizer(ctx, race)
    return race.organizer == ctx.identifier
end

local function isEntrant(ctx, entries)
    for _, e in ipairs(entries) do
        if e.identifier == ctx.identifier then return true end
    end
    return false
end

--- A ghost race is visible to its organizer, its participants and players who entered the PIN.
local function canSee(ctx, race, entries)
    if not isGhost(race) or isOrganizer(ctx, race) then return true end
    if Access.isRaceUnlocked(ctx.identifier, race.id) then return true end
    return isEntrant(ctx, entries or loadEntries(race.id))
end
Races.canSee = canSee

--- Loads a race the player organizes, or fails.
local function requireOrganizedRace(ctx, data)
    local race = loadRace(data.raceId)
    if not race or race.mode ~= Profiles.MODE then Fail('race_not_found') end
    if not isOrganizer(ctx, race) then Fail('not_organizer') end
    return race
end
local function routeOf(race)
    local data = Utils.decode(race.route_data, {})
    return { start = data.start, checkpoints = data.checkpoints or {} }
end

-- Serialisation -------------------------------------------------------------------------------

local function serializeRace(ctx, race, entries, organizer)
    local route = routeOf(race)
    local participants, registered = {}, false
    for _, e in ipairs(entries) do
        participants[#participants + 1] = e.pseudo
        if e.identifier == ctx.identifier then registered = true end
    end
    local scheduledAt = tonumber(race.scheduled_at)
    return {
        id = race.id,
        status = race.status,
        ghost = isGhost(race),
        locked = false,
        pin = organizer and isGhost(race) and race.pin or nil,
        routeName = race.route_name,
        organizerPseudo = race.organizer_pseudo,
        isOrganizer = organizer,
        scheduledAt = scheduledAt,
        type = race.race_type,
        laps = race.laps,
        maxParticipants = race.max_participants,
        participantsCount = #entries,
        participants = participants,
        pointsMinPlace = race.points_min_place,
        cashprizeTotal = tonumber(race.cashprize_total) or 0,
        checkpointCount = #route.checkpoints,
        distance = math.floor(RaceLogic.raceDistance(route, race.race_type, race.laps)),
        isRegistered = registered,
        canStart = organizer and race.status == 'scheduled' and Utils.now() >= scheduledAt,
    }
end

--- Placeholder sent for a ghost race the player has not unlocked: nothing but its id.
local function lockedRace(race)
    return { id = race.id, status = race.status, ghost = true, locked = true }
end

local function serializeLive(state)
    local list = {}
    local positions = RaceLogic.livePositions((function()
        local progress = {}
        for _, p in pairs(state.participants) do
            progress[#progress + 1] = { id = p.entryId, seq = p.seq, lastPassAt = p.lastPassAt }
        end
        return progress
    end)())
    for _, p in pairs(state.participants) do
        list[#list + 1] = {
            pseudo = p.pseudo,
            position = positions[p.entryId],
            finished = p.finished,
            totalTime = p.totalTime,
            progress = #state.sequence > 0 and math.floor(p.seq / #state.sequence * 100) or 0,
        }
    end
    table.sort(list, function(a, b) return a.position < b.position end)
    return list
end

-- Planning & registrations --------------------------------------------------------------------

RPC.register('races:list', function(ctx)
    local rows = MySQL.query.await([[
        SELECT * FROM `skulrag_races_events`
        WHERE `mode` = ? AND `status` IN ('scheduled', 'staging', 'running')
        ORDER BY `scheduled_at` ASC
    ]], { Profiles.MODE }) or {}

    local races, active = {}, {}
    for _, race in ipairs(rows) do
        local entries = loadEntries(race.id)
        local organizer = isOrganizer(ctx, race)
        if not canSee(ctx, race, entries) then
            if race.status == 'scheduled' then races[#races + 1] = lockedRace(race) end
        else
            local item = serializeRace(ctx, race, entries, organizer)
            if race.status == 'scheduled' then
                races[#races + 1] = item
            elseif organizer or item.isRegistered then
                local state = Active[race.id]
                item.live = state and serializeLive(state) or {}
                active[#active + 1] = item
            end
        end
    end
    return { races = races, active = active, now = Utils.now() }
end)

--- Unlocks a ghost race with its PIN: an upcoming race (Races page) or a finished one (History).
RPC.register('race:unlock', function(ctx, data)
    local race = loadRace(data.raceId)
    if not race or race.mode ~= Profiles.MODE or (race.status ~= 'scheduled' and race.status ~= 'finished') then
        Fail('race_not_found')
    end
    local entries = loadEntries(race.id)
    if not canSee(ctx, race, entries) then Access.unlockRace(ctx.identifier, race, data.pin) end
    return serializeRace(ctx, race, entries, isOrganizer(ctx, race))
end)

RPC.register('race:plan', function(ctx, data)
    local organizerProfile = Profiles.require(ctx)
    local route = Routes.loadOwned(ctx, data.routeId)
    if not route.validated or not RaceLogic.isRouteValid(route) then Fail('route_not_validated') end

    local plan, e = RaceLogic.validatePlan(data, Config.Races, Utils.now())
    if not plan then Fail(e) end

    local pin = nil
    if data.ghost == true then
        pin, e = RaceLogic.validatePin(data.pin, Config.GhostRaces)
        if not pin then Fail(e) end
    end

    local now = Utils.now()
    local raceId = MySQL.insert.await([[
        INSERT INTO `skulrag_races_events`
            (`mode`, `route_id`, `route_name`, `route_data`, `organizer`, `organizer_pseudo`, `race_type`, `laps`,
             `max_participants`, `points_min_place`, `cashprize_total`, `scheduled_at`, `status`, `created_at`, `ghost`, `pin`)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?)
    ]], {
        Profiles.MODE, route.id, route.name, json.encode({ start = route.start, checkpoints = route.checkpoints }),
        ctx.identifier, organizerProfile.pseudo, plan.type, plan.laps,
        plan.maxParticipants, plan.pointsMinPlace, plan.cashprizeTotal, plan.scheduledAt, now,
        pin and 1 or 0, pin,
    })
    for _, c in ipairs(plan.cashprizes) do
        MySQL.insert.await('INSERT INTO `skulrag_races_cashprizes` (`race_id`, `position`, `amount`) VALUES (?, ?, ?)',
            { raceId, c.position, c.amount })
    end
    broadcastChanged()
    return { id = raceId }
end)
RPC.register('race:register', function(ctx, data)
    local profile = Profiles.require(ctx)
    local raceId = RaceLogic.toInt(data.raceId)
    if not raceId then Fail('race_not_found') end

    Utils.withLock(lockKey(raceId), function()
        local race = loadRace(raceId)
        if not race or race.mode ~= Profiles.MODE then Fail('race_not_found') end
        if race.status ~= 'scheduled' then Fail('race_not_open') end
        if not canSee(ctx, race) then Fail('race_locked') end
        local count = MySQL.scalar.await('SELECT COUNT(*) FROM `skulrag_races_entries` WHERE `race_id` = ?', { raceId }) or 0
        if race.max_participants and count >= race.max_participants then Fail('race_full') end
        local already = MySQL.scalar.await(
            'SELECT 1 FROM `skulrag_races_entries` WHERE `race_id` = ? AND `profile_id` = ?', { raceId, profile.id })
        if already then Fail('already_registered') end
        MySQL.insert.await([[
            INSERT INTO `skulrag_races_entries` (`race_id`, `profile_id`, `identifier`, `registered_at`) VALUES (?, ?, ?, ?)
        ]], { raceId, profile.id, ctx.identifier, Utils.now() })
    end)
    broadcastChanged()
    return true
end)

RPC.register('race:unregister', function(ctx, data)
    local profile = Profiles.require(ctx)
    local raceId = RaceLogic.toInt(data.raceId)
    if not raceId then Fail('race_not_found') end

    Utils.withLock(lockKey(raceId), function()
        local race = loadRace(raceId)
        if not race or race.mode ~= Profiles.MODE then Fail('race_not_found') end
        if race.status ~= 'scheduled' then Fail('race_not_open') end
        local affected = MySQL.update.await(
            'DELETE FROM `skulrag_races_entries` WHERE `race_id` = ? AND `profile_id` = ?', { raceId, profile.id })
        if (affected or 0) == 0 then Fail('not_registered') end
    end)
    broadcastChanged()
    return true
end)

-- Runtime -------------------------------------------------------------------------------------

local function clientPayload(state)
    return {
        id = state.id,
        ghost = state.ghost,
        name = state.name,
        type = state.type,
        laps = state.laps,
        start = state.route.start,
        checkpoints = state.route.checkpoints,
    }
end

local function buildState(race, entries)
    local route = routeOf(race)
    local state = {
        id = race.id,
        ghost = isGhost(race),
        name = race.route_name,
        type = race.race_type,
        laps = race.laps,
        organizer = race.organizer,
        route = route,
        sequence = RaceLogic.buildSequence(route, race.race_type, race.laps),
        status = race.status,
        goTimer = nil,
        participants = {},
        byIdentifier = {},
        finishCount = 0,
    }
    for _, e in ipairs(entries) do
        state.participants[e.id] = {
            entryId = e.id,
            profileId = e.profile_id,
            identifier = e.identifier,
            pseudo = e.pseudo,
            seq = 0,
            lastPassAt = 0,
            lapStart = nil,
            bestLap = nil,
            finished = false,
            totalTime = nil,
        }
        state.byIdentifier[e.identifier] = e.id
    end
    return state
end

local function sendStaging(state, identifier)
    sendTo(identifier, 'staging', clientPayload(state))
end

local function sendGo(state, identifier, countdownMs)
    local p = state.participants[state.byIdentifier[identifier]]
    if not p or p.finished then return end
    local payload = clientPayload(state)
    payload.countdownMs = countdownMs
    payload.seq = p.seq
    payload.elapsedMs = math.max(0, GetGameTimer() - state.goTimer)
    payload.participantsCount = 0
    for _ in pairs(state.participants) do payload.participantsCount = payload.participantsCount + 1 end
    sendTo(identifier, 'go', payload)
end

local function broadcastProgress(state)
    local progress, total = {}, 0
    for _, p in pairs(state.participants) do
        total = total + 1
        progress[#progress + 1] = { id = p.entryId, seq = p.seq, lastPassAt = p.lastPassAt }
    end
    local positions = RaceLogic.livePositions(progress)
    for _, p in pairs(state.participants) do
        if not p.finished then
            sendTo(p.identifier, 'progress', {
                raceId = state.id, position = positions[p.entryId], total = total, bestLap = p.bestLap,
            })
        end
    end
end

--- Closes a race: final ranking, points, prizes, DNF for unfinished participants.
--- Works from the database so it can also recover races interrupted by a restart.
local function finalize(raceId)
    local race = loadRace(raceId)
    if not race or (race.status ~= 'running' and race.status ~= 'staging') then return false end
    local state = Active[raceId]
    local entries = loadEntries(raceId)
    local cashprizes = loadCashprizes(raceId)

    local list = {}
    for _, e in ipairs(entries) do
        local live = state and state.participants[e.id]
        list[#list + 1] = {
            id = e.id,
            finished = e.status == 'finished',
            totalTime = tonumber(e.total_time) or 0,
            bestLap = tonumber(e.best_lap),
            finishOrder = live and live.finishOrder or 0,
        }
    end

    local results = RaceLogic.rankResults(list, race.points_min_place, cashprizes)
    local byId = {}
    for _, r in ipairs(results) do
        byId[r.id] = r
        MySQL.update.await([[
            UPDATE `skulrag_races_entries`
            SET `status` = ?, `position` = ?, `total_time` = ?, `best_lap` = ?, `points` = ?, `prize` = ?
            WHERE `id` = ?
        ]], { r.status, r.position, r.totalTime, r.bestLap, r.points, r.prize, r.id })
    end
    MySQL.update.await("UPDATE `skulrag_races_events` SET `status` = 'finished', `finished_at` = ? WHERE `id` = ?",
        { Utils.now(), raceId })
    Active[raceId] = nil

    local organizerRaced = false
    for _, e in ipairs(entries) do
        local r = byId[e.id]
        if e.identifier == race.organizer then organizerRaced = true end
        sendTo(e.identifier, 'ended', {
            raceId = raceId, name = race.route_name, status = r.status, position = r.position,
            totalTime = r.totalTime, points = r.points, prize = r.prize,
        })
    end
    if not organizerRaced then
        local src = Bridge.getSourceFromIdentifier(race.organizer)
        if src then Bridge.notify(src, L('race_finished_all', race.route_name), 'inform') end
    end
    broadcastChanged()
    return true
end
Races.finalize = finalize

RPC.register('race:start', function(ctx, data)
    local race = requireOrganizedRace(ctx, data)
    Utils.withLock(lockKey(race.id), function()
        race = loadRace(race.id)
        if race.status ~= 'scheduled' then Fail('race_not_open') end
        if Utils.now() < tonumber(race.scheduled_at) then Fail('race_too_early') end
        local entries = loadEntries(race.id)
        if #entries == 0 then Fail('no_participants') end

        -- Refresh the snapshot with the latest validated version of the route if it still exists.
        if race.route_id then
            local route = Routes.decode(MySQL.single.await(
                'SELECT * FROM `skulrag_races_routes` WHERE `id` = ? AND `mode` = ?', { race.route_id, race.mode }))
            if route and route.validated and RaceLogic.isRouteValid(route) then
                race.route_data = json.encode({ start = route.start, checkpoints = route.checkpoints })
            end
        end
        local route = routeOf(race)
        if not RaceLogic.isRouteValid(route) then Fail('route_incomplete') end

        MySQL.update.await("UPDATE `skulrag_races_events` SET `status` = 'staging', `started_at` = ?, `route_data` = ? WHERE `id` = ?",
            { Utils.now(), race.route_data, race.id })
        race.status = 'staging'

        local state = buildState(race, entries)
        Active[race.id] = state
        for identifier in pairs(state.byIdentifier) do sendStaging(state, identifier) end
        Bridge.notify(ctx.src, L('race_staging_organizer', state.name), 'success')
    end)
    broadcastChanged()
    return true
end)

RPC.register('race:go', function(ctx, data)
    local race = requireOrganizedRace(ctx, data)
    Utils.withLock(lockKey(race.id), function()
        local state = Active[race.id]
        if not state or state.status ~= 'staging' then Fail('race_not_staging') end
        local countdown = math.max(0, Config.Races.countdownSeconds) * 1000
        state.status = 'running'
        state.goTimer = GetGameTimer() + countdown
        for _, p in pairs(state.participants) do p.lapStart = state.goTimer end
        MySQL.update.await("UPDATE `skulrag_races_events` SET `status` = 'running', `go_at` = ? WHERE `id` = ?",
            { Utils.now() + countdown, race.id })
        for identifier in pairs(state.byIdentifier) do sendGo(state, identifier, countdown) end
    end)
    broadcastChanged()
    return true
end)

RPC.register('race:end', function(ctx, data)
    local race = requireOrganizedRace(ctx, data)
    Utils.withLock(lockKey(race.id), function()
        race = loadRace(race.id)
        if race.status ~= 'running' then Fail('race_not_running') end
        finalize(race.id)
    end)
    return true
end)

RPC.register('race:cancel', function(ctx, data)
    local race = requireOrganizedRace(ctx, data)
    Utils.withLock(lockKey(race.id), function()
        race = loadRace(race.id)
        if race.status ~= 'scheduled' and race.status ~= 'staging' then Fail('race_not_cancelable') end
        MySQL.update.await("UPDATE `skulrag_races_events` SET `status` = 'canceled', `finished_at` = ? WHERE `id` = ?",
            { Utils.now(), race.id })
        Active[race.id] = nil
        Access.forgetRace(race.id)
        for _, e in ipairs(loadEntries(race.id)) do
            sendTo(e.identifier, 'canceled', { raceId = race.id, name = race.route_name })
        end
    end)
    broadcastChanged()
    return true
end)

local function distanceOk(src, point)
    local tolerance = Config.Races.serverDistanceTolerance
    if not tolerance then return true end
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return true end
    local c = GetEntityCoords(ped)
    if c.x == 0.0 and c.y == 0.0 and c.z == 0.0 then return true end -- OneSync disabled
    return RaceLogic.distance({ x = c.x, y = c.y, z = c.z }, point) <= tolerance + Config.Races.checkpointRadius
end

RegisterNetEvent('skulrag_races:server:pass', function(raceId, seqIndex)
    local src = source
    raceId, seqIndex = RaceLogic.toInt(raceId), RaceLogic.toInt(seqIndex)
    if not raceId or not seqIndex then return end
    local identifier = Bridge.getIdentifier(src)
    if not identifier then return end

    Utils.withLock(lockKey(raceId), function()
        local state = Active[raceId]
        if not state or state.status ~= 'running' then return end
        local p = state.participants[state.byIdentifier[identifier]]
        if not p or p.finished then return end

        local t = GetGameTimer()
        if t < state.goTimer then return end
        local point = state.sequence[seqIndex]
        if seqIndex ~= p.seq + 1 or not point or not distanceOk(src, point) then
            -- Client is out of sync (or cheating): resend its real progress.
            TriggerClientEvent(EVENT_PREFIX .. 'resync', src, { raceId = raceId, seq = p.seq })
            return
        end

        p.seq = seqIndex
        p.lastPassAt = t
        if state.type == 'lap' and (point.kind == 'lap' or point.kind == 'finish') then
            local lapTime = t - p.lapStart
            if not p.bestLap or lapTime < p.bestLap then p.bestLap = lapTime end
            p.lapStart = t
        end

        if point.kind == 'finish' then
            p.finished = true
            p.totalTime = t - state.goTimer
            state.finishCount = state.finishCount + 1
            p.finishOrder = state.finishCount
            MySQL.update.await([[
                UPDATE `skulrag_races_entries` SET `status` = 'finished', `total_time` = ?, `best_lap` = ?, `position` = ? WHERE `id` = ?
            ]], { p.totalTime, state.type == 'lap' and p.bestLap or nil, p.finishOrder, p.entryId })
            TriggerClientEvent(EVENT_PREFIX .. 'finished', src, {
                raceId = raceId, name = state.name, position = p.finishOrder, totalTime = p.totalTime, bestLap = p.bestLap,
            })
        end

        broadcastProgress(state)

        local allDone = true
        for _, other in pairs(state.participants) do
            if not other.finished then allDone = false break end
        end
        if allDone then finalize(raceId) end
    end)
end)

--- Re-sends the current race to a player (reconnection, character reload, client resource restart).
function Races.syncPlayer(src)
    local identifier = Bridge.getIdentifier(src)
    if not identifier then return end
    for _, state in pairs(Active) do
        if state.byIdentifier[identifier] then
            if state.status == 'staging' then
                sendStaging(state, identifier)
            elseif state.status == 'running' then
                sendGo(state, identifier, math.max(0, state.goTimer - GetGameTimer()))
            end
            return
        end
    end
end

RegisterNetEvent('skulrag_races:server:playerReady', function()
    local src = source
    if DB.awaitReady(15000) then Races.syncPlayer(src) end
end)

-- Recovery after a restart: staging races go back to "scheduled", running races are closed.
DB.onReady(function()
    MySQL.update.await("UPDATE `skulrag_races_events` SET `status` = 'scheduled', `started_at` = NULL WHERE `status` = 'staging'")
    local running = MySQL.query.await("SELECT `id` FROM `skulrag_races_events` WHERE `status` = 'running'") or {}
    for _, r in ipairs(running) do
        Utils.withLock(lockKey(r.id), finalize, r.id)
    end
end)
