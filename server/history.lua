-- Race history (finished races), searchable by route name or participant pseudo, paginated.
-- Ghost races are listed for everyone but only readable by their organizer, their participants
-- and players who unlocked them with the PIN: for other players they are sent as locked
-- placeholders (which can be unlocked with race:unlock) and never match a search.

-- SQL condition "the player can read race r" (3 params: identifier x3).
local VISIBLE = [[(r.`ghost` = 0 OR r.`organizer` = ? OR EXISTS (
    SELECT 1 FROM `skulrag_races_entries` ve WHERE ve.`race_id` = r.`id` AND ve.`identifier` = ?) OR EXISTS (
    SELECT 1 FROM `skulrag_races_unlocks` vu WHERE vu.`race_id` = r.`id` AND vu.`identifier` = ?))]]

RPC.register('history:list', function(ctx, data)
    local pageSize = Config.History.pageSize
    local page = math.max(1, RaceLogic.toInt(data.page) or 1)
    local search = RaceLogic.trim(type(data.search) == 'string' and data.search or '') or ''
    if #search > 64 then search = search:sub(1, 64) end

    local where, params = "r.`mode` = ? AND r.`status` = 'finished'", { Profiles.MODE }
    if search ~= '' then
        local like = '%' .. Utils.escapeLike(search) .. '%'
        where = where .. ' AND ' .. VISIBLE .. [[ AND (r.`route_name` LIKE ? OR EXISTS (
            SELECT 1 FROM `skulrag_races_entries` se JOIN `skulrag_races_profiles` sp ON sp.`id` = se.`profile_id`
            WHERE se.`race_id` = r.`id` AND sp.`pseudo` LIKE ?))]]
        params[#params + 1] = ctx.identifier
        params[#params + 1] = ctx.identifier
        params[#params + 1] = ctx.identifier
        params[#params + 1] = like
        params[#params + 1] = like
    end

    local total = MySQL.scalar.await(('SELECT COUNT(*) FROM `skulrag_races_events` r WHERE %s'):format(where), params) or 0
    local pages = math.max(1, math.ceil(total / pageSize))
    if page > pages then page = pages end

    local listParams = { ctx.identifier, ctx.identifier, ctx.identifier, table.unpack(params) }
    listParams[#listParams + 1] = pageSize
    listParams[#listParams + 1] = (page - 1) * pageSize
    local rows = MySQL.query.await(([[
        SELECT r.`id`, r.`route_name`, r.`ghost`, %s AS visible,
            r.`scheduled_at`, r.`finished_at`, r.`race_type`, r.`laps`, r.`cashprize_total`,
            (SELECT COUNT(*) FROM `skulrag_races_entries` e WHERE e.`race_id` = r.`id`) AS participants,
            (SELECT p.`pseudo` FROM `skulrag_races_entries` e JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
             WHERE e.`race_id` = r.`id` AND e.`position` = 1 LIMIT 1) AS winner
        FROM `skulrag_races_events` r
        WHERE %s
        ORDER BY r.`finished_at` DESC, r.`id` DESC
        LIMIT ? OFFSET ?
    ]]):format(VISIBLE, where), listParams) or {}

    local items = {}
    for _, r in ipairs(rows) do
        local ghost = r.ghost == 1 or r.ghost == true
        local visible = r.visible == 1 or r.visible == true
        if ghost and not visible then
            items[#items + 1] = { id = r.id, ghost = true, locked = true }
        else
            items[#items + 1] = {
                id = r.id,
                ghost = ghost,
                locked = false,
                routeName = r.route_name,
                date = tonumber(r.finished_at) or tonumber(r.scheduled_at),
                type = r.race_type,
                laps = r.laps,
                cashprizeTotal = tonumber(r.cashprize_total) or 0,
                participants = tonumber(r.participants) or 0,
                winner = r.winner,
            }
        end
    end
    return { items = items, total = total, page = page, pages = pages, pageSize = pageSize }
end)

RPC.register('history:get', function(ctx, data)
    local id = RaceLogic.toInt(data.raceId)
    local race = id and MySQL.single.await(
        "SELECT * FROM `skulrag_races_events` WHERE `id` = ? AND `mode` = ? AND `status` = 'finished'", { id, Profiles.MODE })
    if not race then Fail('race_not_found') end

    local ghost = race.ghost == 1 or race.ghost == true
    if ghost and race.organizer ~= ctx.identifier then
        local participated = MySQL.scalar.await(
            'SELECT 1 FROM `skulrag_races_entries` WHERE `race_id` = ? AND `identifier` = ?', { id, ctx.identifier })
        if not participated and not Access.isRaceUnlocked(ctx.identifier, id) then Fail('race_locked') end
    end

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
        ghost = ghost,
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
