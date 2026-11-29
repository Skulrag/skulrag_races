-- Illegal section management (managers only): statistics, PIN, moderation.
-- Players are only identified by their pseudo, identities are never exposed.

local function top3(board)
    if board == 'earnings' then
        return MySQL.query.await([[
            SELECT p.`pseudo`, SUM(e.`prize`) AS value
            FROM `skulrag_races_entries` e
            JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
            JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
            WHERE r.`mode` = 'illegal' AND r.`status` = 'finished'
            GROUP BY p.`id`, p.`pseudo`
            HAVING value > 0
            ORDER BY value DESC, p.`pseudo` ASC
            LIMIT 3
        ]]) or {}
    end
    return MySQL.query.await([[
        SELECT p.`pseudo`, SUM(e.`points`) AS value
        FROM `skulrag_races_entries` e
        JOIN `skulrag_races_profiles` p ON p.`id` = e.`profile_id`
        JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
        WHERE r.`mode` = 'illegal' AND r.`status` = 'finished'
        GROUP BY p.`id`, p.`pseudo`
        HAVING value > 0
        ORDER BY value DESC, p.`pseudo` ASC
        LIMIT 3
    ]]) or {}
end

RPC.register('manage:stats', function(ctx, data)
    Access.requireManager(ctx)
    local counts = MySQL.single.await([[
        SELECT
            COALESCE(SUM(CASE WHEN `status` <> 'canceled' THEN 1 ELSE 0 END), 0) AS total,
            COALESCE(SUM(CASE WHEN `status` = 'finished' THEN 1 ELSE 0 END), 0) AS finished,
            COALESCE(SUM(CASE WHEN `status` IN ('scheduled', 'staging', 'running') THEN 1 ELSE 0 END), 0) AS upcoming
        FROM `skulrag_races_events` WHERE `mode` = 'illegal'
    ]]) or {}
    local routes = MySQL.scalar.await(
        "SELECT COUNT(*) FROM `skulrag_races_routes` WHERE `mode` = 'illegal' AND `validated` = 1") or 0

    local board = data.board == 'earnings' and 'earnings' or 'points'
    local top = {}
    for i, row in ipairs(top3(board)) do
        top[i] = { rank = i, pseudo = row.pseudo, value = tonumber(row.value) or 0 }
    end

    return {
        races = tonumber(counts.total) or 0,
        finishedRaces = tonumber(counts.finished) or 0,
        upcomingRaces = tonumber(counts.upcoming) or 0,
        usableRoutes = tonumber(routes) or 0,
        board = board,
        top = top,
    }
end)

RPC.register('manage:setPin', function(ctx, data)
    Access.requireManager(ctx)
    local pin, e = RaceLogic.validatePin(data.pin, Config.Illegal)
    if not pin then Fail(e) end
    Access.setPin(pin)
    return true
end)

RPC.register('manage:players', function(ctx)
    Access.requireManager(ctx)
    local rows = MySQL.query.await([[
        SELECT p.*,
            (SELECT COALESCE(SUM(e.`points`), 0) FROM `skulrag_races_entries` e
             JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
             WHERE e.`profile_id` = p.`id` AND r.`status` = 'finished') AS points,
            (SELECT COUNT(*) FROM `skulrag_races_entries` e
             JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
             WHERE e.`profile_id` = p.`id` AND r.`status` = 'finished') AS races
        FROM `skulrag_races_profiles` p
        WHERE p.`mode` = 'illegal'
        ORDER BY p.`pseudo` ASC
    ]]) or {}
    local list = {}
    for _, row in ipairs(rows) do
        list[#list + 1] = {
            id = row.id,
            pseudo = row.pseudo,
            createdAt = tonumber(row.created_at),
            points = tonumber(row.points) or 0,
            races = tonumber(row.races) or 0,
            ban = Profiles.banInfo(row),
        }
    end
    return list
end)

local function requirePlayer(data)
    local id = RaceLogic.toInt(data.profileId)
    local profile = id and Profiles.getById(id, 'illegal')
    if not profile then Fail('player_not_found') end
    return profile
end

RPC.register('manage:player', function(ctx, data)
    Access.requireManager(ctx)
    local profile = requirePlayer(data)
    local recent = MySQL.query.await([[
        SELECT r.`id`, r.`route_name`, r.`finished_at`, e.`status`, e.`position`, e.`total_time`, e.`points`, e.`prize`
        FROM `skulrag_races_entries` e JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
        WHERE e.`profile_id` = ? AND r.`status` = 'finished'
        ORDER BY r.`finished_at` DESC LIMIT 10
    ]], { profile.id }) or {}
    local races = {}
    for _, r in ipairs(recent) do
        races[#races + 1] = {
            id = r.id, routeName = r.route_name, date = tonumber(r.finished_at), status = r.status,
            position = r.position, totalTime = tonumber(r.total_time) or 0, points = r.points, prize = tonumber(r.prize) or 0,
        }
    end
    local out = Profiles.serialize(profile, true)
    out.recent = races
    return out
end)

RPC.register('manage:ban', function(ctx, data)
    Access.requireManager(ctx)
    local profile = requirePlayer(data)
    local untilMs = tonumber(data.bannedUntil)
    if untilMs and untilMs <= Utils.now() then Fail('ban_date_past') end
    local reason = RaceLogic.trim(type(data.reason) == 'string' and data.reason or '') or ''
    if #reason > 255 then reason = reason:sub(1, 255) end

    MySQL.update.await([[
        UPDATE `skulrag_races_profiles` SET `banned_until` = ?, `banned_permanent` = ?, `ban_reason` = ? WHERE `id` = ?
    ]], { untilMs and math.floor(untilMs) or nil, untilMs and 0 or 1, reason ~= '' and reason or nil, profile.id })
    Races.removeProfileFromScheduled(profile.id)

    local src = Bridge.getSourceFromIdentifier(profile.identifier)
    if src then
        Access.lock(src)
        TriggerClientEvent('skulrag_races:client:racesChanged', src, 'illegal')
    end
    return Profiles.serialize(Profiles.getById(profile.id, 'illegal'), true)
end)

RPC.register('manage:unban', function(ctx, data)
    Access.requireManager(ctx)
    local profile = requirePlayer(data)
    MySQL.update.await([[
        UPDATE `skulrag_races_profiles` SET `banned_until` = NULL, `banned_permanent` = 0, `ban_reason` = NULL WHERE `id` = ?
    ]], { profile.id })
    return Profiles.serialize(Profiles.getById(profile.id, 'illegal'), true)
end)
