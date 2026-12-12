-- Server core (RPC dispatcher, ghost race PIN access) with stubbed FiveM, oxmysql and driver APIs.

local clock = 1700000000
os.time = function() return clock end

local rpcHandler

Config = {
    Debug = false,
    GhostRaces = { pinMinLength = 4, pinMaxLength = 8, maxPinAttempts = 3, pinLockoutSeconds = 60 },
}
lib = { callback = { register = function(name, fn) if name == 'skulrag_races:rpc' then rpcHandler = fn end end } }
function GetCurrentResourceName() return 'skulrag_races' end
function AddEventHandler() end
function Wait() end
DB = { awaitReady = function() return true end }

-- Minimal in-memory skulrag_races_unlocks table behind the oxmysql calls used by Access.
local unlocks = {}
MySQL = {
    scalar = { await = function(_, p) return (unlocks[p[1]] or {})[p[2]] and 1 or nil end },
    insert = { await = function(_, p) unlocks[p[1]] = unlocks[p[1]] or {}; unlocks[p[1]][p[2]] = true; return 1 end },
    update = { await = function(_, p) unlocks[p[1]] = nil; return 1 end },
}
Bridge = {
    getIdentifier = function(src) if src ~= 99 then return 'CID' .. src end end,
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

describe('Ghost race PIN', function()
    local function try(fn)
        local ok, e = pcall(fn)
        if ok then return nil end
        return type(e) == 'table' and e.code or tostring(e)
    end
    local race = { id = 7, pin = '4321' }

    it('unlocks the race for this character only', function()
        expect(Access.isRaceUnlocked('A', 7)).toBe(false)
        expect(try(function() Access.unlockRace('A', race, '4321') end)).toBeNil()
        expect(Access.isRaceUnlocked('A', 7)).toBe(true)
        expect(Access.isRaceUnlocked('B', 7)).toBe(false)
        expect(Access.isRaceUnlocked('A', 8)).toBe(false)
    end)
    it('accepts a numeric PIN', function()
        expect(try(function() Access.unlockRace('N', race, 4321) end)).toBeNil()
    end)
    it('rejects a wrong PIN, then locks out after too many attempts', function()
        expect(try(function() Access.unlockRace('C', race, '0000') end)).toBe('pin_wrong')
        expect(try(function() Access.unlockRace('C', race, nil) end)).toBe('pin_wrong')
        expect(try(function() Access.unlockRace('C', race, '0000') end)).toBe('pin_locked')
        expect(try(function() Access.unlockRace('C', race, '4321') end)).toBe('pin_locked')
        clock = clock + 61
        expect(try(function() Access.unlockRace('C', race, '4321') end)).toBeNil()
    end)
    it('never unlocks a race without PIN', function()
        expect(try(function() Access.unlockRace('D', { id = 9 }, '') end)).toBe('pin_wrong')
    end)
    it('keeps unlocks in the database (no memory state)', function()
        unlocks[7] = { Z = true }
        expect(Access.isRaceUnlocked('Z', 7)).toBe(true)
    end)
    it('forgetRace clears every unlock of a canceled race', function()
        Access.unlockRace('E', race, '4321')
        Access.forgetRace(7)
        expect(Access.isRaceUnlocked('A', 7)).toBe(false)
        expect(Access.isRaceUnlocked('E', 7)).toBe(false)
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
