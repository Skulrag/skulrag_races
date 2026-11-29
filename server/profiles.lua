-- Racer profiles. Legal and illegal profiles are fully separate (one of each per character).
-- Identity is never sent to the UI: players are only known by their pseudo.

Profiles = {}

function Profiles.get(identifier, mode)
    return MySQL.single.await(
        'SELECT * FROM `skulrag_races_profiles` WHERE `identifier` = ? AND `mode` = ?', { identifier, mode })
end

function Profiles.getById(id, mode)
    return MySQL.single.await('SELECT * FROM `skulrag_races_profiles` WHERE `id` = ? AND `mode` = ?', { id, mode })
end

--- Returns the profile or fails. Banned illegal profiles fail unless allowBanned.
function Profiles.require(ctx, mode, allowBanned)
    local profile = Profiles.get(ctx.identifier, mode)
    if not profile then Fail('no_profile') end
    if not allowBanned and mode == 'illegal' and RaceLogic.isBanned(profile, Utils.now()) then Fail('banned') end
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

function Profiles.banInfo(profile)
    local now = Utils.now()
    local banned = RaceLogic.isBanned(profile, now)
    return {
        banned = banned,
        permanent = banned and (profile.banned_permanent == 1 or profile.banned_permanent == true),
        bannedUntil = banned and tonumber(profile.banned_until) or nil,
        reason = banned and profile.ban_reason or nil,
    }
end

function Profiles.serialize(profile, withStats)
    if not profile then return nil end
    local out = {
        id = profile.id,
        pseudo = profile.pseudo,
        mode = profile.mode,
        createdAt = tonumber(profile.created_at),
    }
    if withStats then out.stats = Profiles.stats(profile.id) end
    if profile.mode == 'illegal' then out.ban = Profiles.banInfo(profile) end
    return out
end

RPC.register('profile:get', function(ctx, data)
    Access.requireMode(ctx, data.mode)
    return Profiles.serialize(Profiles.get(ctx.identifier, data.mode), true)
end)

RPC.register('profile:create', function(ctx, data)
    Access.requireMode(ctx, data.mode)
    local pseudo, e = RaceLogic.validatePseudo(data.pseudo, Config.Profiles)
    if not pseudo then Fail(e) end

    return Utils.withLock('profile:' .. data.mode, function()
        if Profiles.get(ctx.identifier, data.mode) then Fail('profile_exists') end
        local taken = MySQL.scalar.await(
            'SELECT 1 FROM `skulrag_races_profiles` WHERE `mode` = ? AND `pseudo` = ?', { data.mode, pseudo })
        if taken then Fail('pseudo_taken') end

        MySQL.insert.await([[
            INSERT INTO `skulrag_races_profiles` (`identifier`, `mode`, `pseudo`, `created_at`) VALUES (?, ?, ?, ?)
        ]], { ctx.identifier, data.mode, pseudo, Utils.now() })
        return Profiles.serialize(Profiles.get(ctx.identifier, data.mode), true)
    end)
end)
