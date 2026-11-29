-- Server core (RPC dispatcher, illegal access / PIN) with stubbed FiveM, oxmysql and driver APIs.

local clock = 1700000000
os.time = function() return clock end

local rpcHandler
local stored = { pin = '4321', managers = { ['MGR1'] = true } }
local items = {}

Config = {
    Debug = false,
    Illegal = { accessItem = 'ghost_usb', unlockMinutes = 10, maxPinAttempts = 3, pinLockoutSeconds = 60, pinMinLength = 4, pinMaxLength = 8 },
}
lib = { callback = { register = function(name, fn) if name == 'skulrag_races:rpc' then rpcHandler = fn end end } }
function GetCurrentResourceName() return 'skulrag_races' end
function AddEventHandler() end
function Wait() end
DB = { awaitReady = function() return true end }
Bridge = {
    getIdentifier = function(src) if src ~= 99 then return 'CID' .. src end end,
    hasItem = function(src, item) return items[src] == item end,
}
MySQL = {
    scalar = { await = function(query, params)
        if query:find('skulrag_races_settings') then return stored.pin end
        if query:find('skulrag_races_managers') then return stored.managers[params[1]] and 1 or nil end
    end },
    query = { await = function(_, params) stored.pin = params[1] end },
}

loadResourceFile('server/main.lua')

describe('RPC dispatcher', function()
    RPC.register('test:ok', function(ctx, data) return { who = ctx.identifier, n = data.n } end)
    RPC.register('test:fail', function() Fail('nope') end)
    RPC.register('test:crash', function() error('boom') end)

    it('returns data on success', function()
        local r = rpcHandler(1, 'test:ok', { n = 2 })
        expect(r.ok).toBe(true)
        expect(r.data.who).toBe('CID1')
        expect(r.data.n).toBe(2)
    end)
    it('maps Fail() to an error code', function()
        local r = rpcHandler(1, 'test:fail', {})
        expect(r.ok).toBe(false)
        expect(r.error).toBe('nope')
    end)
    it('hides internal errors', function()
        local _print = print
        print = function() end
        local r = rpcHandler(1, 'test:crash', {})
        print = _print
        expect(r.error).toBe('internal')
    end)
    it('rejects unknown actions and unloaded players', function()
        expect(rpcHandler(1, 'nope', {}).error).toBe('unknown_action')
        expect(rpcHandler(99, 'test:ok', {}).error).toBe('not_loaded')
    end)
end)

describe('Illegal access', function()
    local function try(fn)
        local ok, e = pcall(fn)
        if ok then return nil end
        return type(e) == 'table' and e.code or tostring(e)
    end

    it('requires the configured item', function()
        items[1] = nil
        expect(Access.hasItem(1)).toBe(false)
        expect(try(function() Access.unlock(1, '4321') end)).toBe('no_item')
    end)
    it('no item needed when accessItem = false', function()
        Config.Illegal.accessItem = false
        expect(Access.hasItem(1)).toBe(true)
        Config.Illegal.accessItem = 'ghost_usb'
    end)
    it('unlocks with the right PIN and expires', function()
        items[2] = 'ghost_usb'
        expect(try(function() Access.unlock(2, '4321') end)).toBeNil()
        expect(Access.isUnlocked(2)).toBe(true)
        clock = clock + 11 * 60
        expect(Access.isUnlocked(2)).toBe(false)
    end)
    it('locks out after too many wrong PINs', function()
        items[3] = 'ghost_usb'
        expect(try(function() Access.unlock(3, '0000') end)).toBe('pin_wrong')
        expect(try(function() Access.unlock(3, '0000') end)).toBe('pin_wrong')
        expect(try(function() Access.unlock(3, '0000') end)).toBe('pin_locked')
        expect(try(function() Access.unlock(3, '4321') end)).toBe('pin_locked')
        clock = clock + 61
        expect(try(function() Access.unlock(3, '4321') end)).toBeNil()
    end)
    it('requireIllegal fails when locked, or when the item was lost', function()
        items[4] = 'ghost_usb'
        expect(try(function() Access.requireIllegal({ src = 4 }) end)).toBe('locked')
        Access.unlock(4, '4321')
        expect(try(function() Access.requireIllegal({ src = 4 }) end)).toBeNil()
        items[4] = nil
        expect(try(function() Access.requireIllegal({ src = 4 }) end)).toBe('no_item')
        items[4] = 'ghost_usb'
        expect(Access.isUnlocked(4)).toBe(false)
    end)
    it('only managers pass requireManager', function()
        items[5] = 'ghost_usb'
        Access.unlock(5, '4321')
        expect(try(function() Access.requireManager({ src = 5, identifier = 'CID5' }) end)).toBe('not_manager')
        expect(try(function() Access.requireManager({ src = 5, identifier = 'MGR1' }) end)).toBeNil()
    end)
    it('requireMode validates the mode', function()
        expect(try(function() Access.requireMode({ src = 6 }, 'other') end)).toBe('invalid_mode')
        expect(try(function() Access.requireMode({ src = 6 }, 'legal') end)).toBeNil()
    end)
end)

describe('Utils', function()
    it('escapes LIKE wildcards', function()
        expect(Utils.escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\')
    end)
    it('withLock returns results and propagates errors', function()
        expect(Utils.withLock('k', function(a, b) return a + b end, 1, 2)).toBe(3)
        local ok = pcall(Utils.withLock, 'k', function() error('x') end)
        expect(ok).toBe(false)
        expect(Utils.withLock('k', function() return 'free' end)).toBe('free')
    end)
end)
