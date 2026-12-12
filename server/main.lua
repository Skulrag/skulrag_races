-- Core helpers: RPC dispatcher, access control and small utilities shared by the server modules.

RPC = { handlers = {} }
Access = {}
Utils = {}

local RESOURCE = GetCurrentResourceName()

function Utils.now()
    return os.time() * 1000
end

function Utils.debug(...)
    if Config.Debug then print(('[^5%s^7]'):format(RESOURCE), ...) end
end

--- Throws a business error caught by the RPC dispatcher and sent to the UI as an error code.
function Fail(code)
    error({ code = code }, 0)
end

function Utils.decode(str, fallback)
    if type(str) ~= 'string' or str == '' then return fallback end
    local ok, value = pcall(json.decode, str)
    if ok and value ~= nil then return value end
    return fallback
end

function Utils.escapeLike(str)
    return (str:gsub('[\\%%_]', '\\%0'))
end

--- Serialises async operations on the same key (e.g. one race) to avoid races between awaits.
local locks = {}
function Utils.withLock(key, fn, ...)
    while locks[key] do Wait(0) end
    locks[key] = true
    local results = table.pack(pcall(fn, ...))
    locks[key] = nil
    if not results[1] then error(results[2], 0) end
    return table.unpack(results, 2, results.n)
end

-- RPC -------------------------------------------------------------------------------------------

--- handler(ctx, data) -> result | Fail(code)
--- ctx = { src, identifier }
function RPC.register(name, handler)
    RPC.handlers[name] = handler
end

lib.callback.register('skulrag_races:rpc', function(src, name, data)
    if not DB.awaitReady(10000) then return { ok = false, error = 'not_ready' } end
    local handler = type(name) == 'string' and RPC.handlers[name]
    if not handler then return { ok = false, error = 'unknown_action' } end

    local identifier = Bridge.getIdentifier(src)
    if not identifier then return { ok = false, error = 'not_loaded' } end

    local ok, result = pcall(handler, { src = src, identifier = identifier }, type(data) == 'table' and data or {})
    if ok then return { ok = true, data = result } end

    if type(result) == 'table' and result.code then
        return { ok = false, error = result.code }
    end
    print(('[^1%s^7] RPC "%s" failed: %s'):format(RESOURCE, name, tostring(result)))
    return { ok = false, error = 'internal' }
end)

-- Ghost races access ---------------------------------------------------------------------------
-- A ghost race is hidden behind a PIN chosen by its organizer. Unlocks are stored per character
-- (identifier) in skulrag_races_unlocks, so they survive restarts and keep the race readable in
-- the history. The organizer and registered participants always see the race.

local pinFails = {}       -- [identifier] = { count, lockedUntil } (anti-bruteforce, memory only)

function Access.isRaceUnlocked(identifier, raceId)
    return MySQL.scalar.await(
        'SELECT 1 FROM `skulrag_races_unlocks` WHERE `race_id` = ? AND `identifier` = ?', { raceId, identifier }) ~= nil
end

--- Drops every unlock of a race that will never be listed again (canceled).
function Access.forgetRace(raceId)
    MySQL.update.await('DELETE FROM `skulrag_races_unlocks` WHERE `race_id` = ?', { raceId })
end

--- Checks a PIN against the race PIN, with a temporary lockout after too many wrong attempts.
--- Returns true or Fail(code).
function Access.unlockRace(identifier, race, pin)
    local cfg = Config.GhostRaces
    local now = Utils.now()
    local fails = pinFails[identifier]
    if fails and fails.lockedUntil and fails.lockedUntil > now then Fail('pin_locked') end

    if type(pin) == 'number' then pin = tostring(math.floor(pin)) end
    if type(pin) ~= 'string' or race.pin == nil or pin ~= tostring(race.pin) then
        fails = fails or { count = 0 }
        fails.count = fails.count + 1
        if fails.count >= cfg.maxPinAttempts then
            fails.count = 0
            fails.lockedUntil = now + cfg.pinLockoutSeconds * 1000
            pinFails[identifier] = fails
            Fail('pin_locked')
        end
        pinFails[identifier] = fails
        Fail('pin_wrong')
    end

    pinFails[identifier] = nil
    MySQL.insert.await(
        'INSERT IGNORE INTO `skulrag_races_unlocks` (`race_id`, `identifier`, `unlocked_at`) VALUES (?, ?, ?)',
        { race.id, identifier, now })
    return true
end
