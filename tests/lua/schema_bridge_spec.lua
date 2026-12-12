-- Schema definitions & integrity helpers (server/db.lua) and framework drivers (bridge/).

function GetCurrentResourceName() return 'skulrag_races' end
function GetGameTimer() return 0 end
function CreateThread(fn) fn() end
MySQL = { ready = function() end }
loadResourceFile('shared/logic.lua')
loadResourceFile('server/db.lua')

describe('DB.normalizeType', function()
    it('strips integer display widths (MariaDB / MySQL 5.7)', function()
        expect(DB.normalizeType('int(11)')).toBe('int')
        expect(DB.normalizeType('bigint(20) unsigned')).toBe('bigint')
        expect(DB.normalizeType('tinyint(1)')).toBe('tinyint')
        expect(DB.normalizeType('INT')).toBe('int')
    end)
    it('keeps other lengths', function()
        expect(DB.normalizeType('varchar(64)')).toBe('varchar(64)')
        expect(DB.normalizeType('LONGTEXT')).toBe('longtext')
    end)
end)

describe('DB.TABLES', function()
    it('every expected column type is already normalized (no false integrity alerts)', function()
        for _, t in ipairs(DB.TABLES) do
            for _, c in ipairs(t.columns) do
                expect(DB.normalizeType(c.type)).toBe(c.type)
            end
        end
    end)
    it('primary keys and indexes reference existing columns', function()
        for _, t in ipairs(DB.TABLES) do
            local cols = {}
            for _, c in ipairs(t.columns) do cols[c.name] = true end
            for _, k in ipairs(t.primary) do expect(cols[k]).toBe(true) end
            for _, idx in ipairs(t.indexes) do
                for _, c in ipairs(idx.columns) do expect(cols[c]).toBe(true) end
            end
        end
    end)
    it('generates CREATE TABLE IF NOT EXISTS statements', function()
        local sql = DB.createStatement(DB.TABLES[1])
        expect(sql).toContain('CREATE TABLE IF NOT EXISTS `skulrag_races_profiles`')
        expect(sql).toContain('`id` INT NOT NULL AUTO_INCREMENT')
        expect(sql).toContain('UNIQUE INDEX `uniq_mode_pseudo` (`mode`, `pseudo`)')
        expect(sql).toContain('PRIMARY KEY (`id`)')
    end)
    it('race events carry the ghost flag and its PIN', function()
        local sql = DB.createStatement(DB.TABLES[3])
        expect(sql).toContain('CREATE TABLE IF NOT EXISTS `skulrag_races_events`')
        expect(sql).toContain('`ghost` TINYINT NOT NULL DEFAULT 0')
        expect(sql).toContain('`pin` VARCHAR(16) NULL')
    end)
end)

describe('Bridge', function()
    local states = {}
    function IsDuplicityVersion() return true end
    function GetResourceState(name) return states[name] or 'missing' end
    json = { encode = function() return '[]' end }
    Config = { Framework = 'auto' }

    local function freshBridge()
        loadResourceFile('bridge/registry.lua')
        loadResourceFile('bridge/drivers/qbx/server.lua')
    end

    it('rejects incomplete drivers', function()
        freshBridge()
        local ok, err = pcall(Bridge.register, 'broken', { resource = 'x', getIdentifier = function() end })
        expect(ok).toBe(false)
        expect(tostring(err)).toContain('missing function')
    end)
    it('auto mode picks the driver whose framework is present', function()
        freshBridge()
        states.qbx_core = 'started'
        loadResourceFile('bridge/loader.lua')
        expect(Bridge.name).toBe('qbx')
        expect(type(Bridge.getIdentifier)).toBe('function')
        expect(type(Bridge.hasItem)).toBe('function')
    end)
    it('fails clearly when no driver matches', function()
        freshBridge()
        states.qbx_core = nil
        local ok, err = pcall(loadResourceFile, 'bridge/loader.lua')
        expect(ok).toBe(false)
        expect(tostring(err)).toContain('no framework driver found')
    end)
    it('explicit Config.Framework selects the driver', function()
        freshBridge()
        Config.Framework = 'qbx'
        loadResourceFile('bridge/loader.lua')
        expect(Bridge.name).toBe('qbx')
    end)
    it('qbx driver: hasItem uses ox_inventory', function()
        states.ox_inventory = 'started'
        exports = { ox_inventory = { GetItemCount = function(_, src, item) return src == 1 and item == 'ghost_usb' and 1 or 0 end } }
        expect(Bridge.hasItem(1, 'ghost_usb')).toBe(true)
        expect(Bridge.hasItem(2, 'ghost_usb')).toBe(false)
        expect(Bridge.hasItem(2, nil)).toBe(true)
    end)
end)
