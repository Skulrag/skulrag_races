-- Racer profiles (one per character). Identity is never sent to the UI: players are only known by their pseudo.
--
-- The `mode` column is a leftover of v2.0 (legal / illegal profiles). Since v2.1 every profile, route and
-- race is written with mode 'legal'; rows of the old illegal section are kept in the database but ignored.

Profiles = {}

Profiles.MODE = 'legal'

function Profiles.get(identifier)
    return MySQL.single.await(
        'SELECT * FROM `skulrag_races_profiles` WHERE `identifier` = ? AND `mode` = ?', { identifier, Profiles.MODE })
end

--- Returns the player's profile or fails with 'no_profile'.
function Profiles.require(ctx)
    local profile = Profiles.get(ctx.identifier)
    if not profile then Fail('no_profile') end
    return profile
end

function Profiles.stats(profileId)
    local s = MySQL.single.await([[
        SELECT
            COUNT(*) AS races,
            COALESCE(SUM(CASE WHEN e.`position` = 1 THEN 1 ELSE 0 END), 0) AS wins,
            COALESCE(SUM(CASE WHEN e.`status` = 'finished' THEN 1 ELSE 0 END), 0) AS finished,
            COALESCE(SUM(e.`prize`), 0) AS earnings,
            COALESCE(SUM(e.`points`), 0) AS points,
            MIN(CASE WHEN e.`status` = 'finished' AND e.`total_time` > 0 THEN e.`total_time` END) AS bestTime,
            MIN(CASE WHEN e.`status` = 'finished' AND e.`best_lap` > 0 THEN e.`best_lap` END) AS bestLap
        FROM `skulrag_races_entries` e
        JOIN `skulrag_races_events` r ON r.`id` = e.`race_id`
        WHERE e.`profile_id` = ? AND r.`status` = 'finished'
    ]], { profileId }) or {}
    return {
        races = tonumber(s.races) or 0,
        wins = tonumber(s.wins) or 0,
        finished = tonumber(s.finished) or 0,
        earnings = tonumber(s.earnings) or 0,
        points = tonumber(s.points) or 0,
        bestTime = tonumber(s.bestTime),
        bestLap = tonumber(s.bestLap),
    }
end

function Profiles.serialize(profile, withStats)
    if not profile then return nil end
    local out = {
        id = profile.id,
        pseudo = profile.pseudo,
        createdAt = tonumber(profile.created_at),
    }
    if withStats then out.stats = Profiles.stats(profile.id) end
    return out
end

RPC.register('profile:get', function(ctx)
    return Profiles.serialize(Profiles.get(ctx.identifier), true)
end)

RPC.register('profile:create', function(ctx, data)
    local pseudo, e = RaceLogic.validatePseudo(data.pseudo, Config.Profiles)
    if not pseudo then Fail(e) end

    return Utils.withLock('profile:create', function()
        if Profiles.get(ctx.identifier) then Fail('profile_exists') end
        local taken = MySQL.scalar.await(
            'SELECT 1 FROM `skulrag_races_profiles` WHERE `mode` = ? AND `pseudo` = ?', { Profiles.MODE, pseudo })
        if taken then Fail('pseudo_taken') end

        MySQL.insert.await([[
            INSERT INTO `skulrag_races_profiles` (`identifier`, `mode`, `pseudo`, `created_at`) VALUES (?, ?, ?, ?)
        ]], { ctx.identifier, Profiles.MODE, pseudo, Utils.now() })
        return Profiles.serialize(Profiles.get(ctx.identifier), true)
    end)
end)

--- Races organized by the player (every status), newest first, paginated.
RPC.register('profile:organized', function(ctx, data)
    Profiles.require(ctx)
    local pageSize = Config.History.pageSize
    local page = math.max(1, RaceLogic.toInt(data.page) or 1)

    local total = MySQL.scalar.await(
        'SELECT COUNT(*) FROM `skulrag_races_events` WHERE `mode` = ? AND `organizer` = ?',
        { Profiles.MODE, ctx.identifier }) or 0
    local pages = math.max(1, math.ceil(total / pageSize))
    if page > pages then page = pages end

    local rows = MySQL.query.await([[
        SELECT r.`id`, r.`route_name`, r.`status`, r.`scheduled_at`, r.`finished_at`, r.`race_type`, r.`laps`,
            r.`cashprize_total`, r.`ghost`, r.`pin`,
            (SELECT COUNT(*) FROM `skulrag_races_entries` e WHERE e.`race_id` = r.`id`) AS participants
        FROM `skulrag_races_events` r
        WHERE r.`mode` = ? AND r.`organizer` = ?
        ORDER BY r.`scheduled_at` DESC, r.`id` DESC
        LIMIT ? OFFSET ?
    ]], { Profiles.MODE, ctx.identifier, pageSize, (page - 1) * pageSize }) or {}

    local items = {}
    for _, r in ipairs(rows) do
        local ghost = r.ghost == 1 or r.ghost == true
        items[#items + 1] = {
            id = r.id,
            routeName = r.route_name,
            status = r.status,
            scheduledAt = tonumber(r.scheduled_at),
            finishedAt = tonumber(r.finished_at),
            type = r.race_type,
            laps = r.laps,
            cashprizeTotal = tonumber(r.cashprize_total) or 0,
            participants = tonumber(r.participants) or 0,
            ghost = ghost,
            pin = ghost and r.pin or nil,
        }
    end
    return { items = items, total = total, page = page, pages = pages, pageSize = pageSize }
end)
