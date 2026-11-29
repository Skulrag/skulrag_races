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

function Utils.isMode(mode)
    return mode == 'legal' or mode == 'illegal'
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

-- Access control ------------------------------------------------------------------------------

local unlocked = {}   -- [src] = expiresAt (ms)
local pinFails = {}   -- [src] = { count, lockedUntil }

function Access.hasItem(src)
    local item = Config.Illegal.accessItem
    if not item then return true end
    return Bridge.hasItem(src, item) == true
end

function Access.isUnlocked(src)
    local expires = unlocked[src]
    return expires ~= nil and expires > Utils.now()
end

local function touch(src)
    unlocked[src] = Utils.now() + (Config.Illegal.unlockMinutes or 10) * 60000
end

function Access.lock(src)
    unlocked[src] = nil
end

function Access.isManager(identifier)
    return MySQL.scalar.await('SELECT 1 FROM `skulrag_races_managers` WHERE `identifier` = ?', { identifier }) ~= nil
end

function Access.getPin()
    return MySQL.scalar.await('SELECT `value` FROM `skulrag_races_settings` WHERE `key` = ?', { 'illegal_pin' })
end

function Access.setPin(pin)
    MySQL.query.await([[
        INSERT INTO `skulrag_races_settings` (`key`, `value`) VALUES ('illegal_pin', ?)
        ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)
    ]], { pin })
end

--- Tries to unlock the illegal section with a PIN. Returns true or Fail(code).
function Access.unlock(src, pin)
    if not Access.hasItem(src) then Fail('no_item') end
    local now = Utils.now()
    local fails = pinFails[src]
    if fails and fails.lockedUntil and fails.lockedUntil > now then Fail('pin_locked') end

    local expected = Access.getPin()
    if type(pin) == 'number' then pin = tostring(math.floor(pin)) end
    if type(pin) ~= 'string' or pin ~= expected then
        fails = fails or { count = 0 }
        fails.count = fails.count + 1
        if fails.count >= Config.Illegal.maxPinAttempts then
            fails.count = 0
            fails.lockedUntil = now + Config.Illegal.pinLockoutSeconds * 1000
            pinFails[src] = fails
            Fail('pin_locked')
        end
        pinFails[src] = fails
        Fail('pin_wrong')
    end

    pinFails[src] = nil
    touch(src)
    return true
end

--- Guard for every illegal action: item + unlocked PIN.
function Access.requireIllegal(ctx)
    if not Access.hasItem(ctx.src) then
        Access.lock(ctx.src)
        Fail('no_item')
    end
    if not Access.isUnlocked(ctx.src) then Fail('locked') end
    touch(ctx.src)
end

function Access.requireManager(ctx)
    Access.requireIllegal(ctx)
    if not Access.isManager(ctx.identifier) then Fail('not_manager') end
end

--- Validates the mode and applies the illegal guard when needed.
function Access.requireMode(ctx, mode)
    if not Utils.isMode(mode) then Fail('invalid_mode') end
    if mode == 'illegal' then Access.requireIllegal(ctx) end
end

AddEventHandler('playerDropped', function()
    unlocked[source] = nil
    pinFails[source] = nil
end)
