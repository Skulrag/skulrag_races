-- Database schema: tables are created on resource start and their integrity is checked
-- (missing columns are added, wrong types / nullability are fixed, missing indexes are created).

DB = { ready = false, failed = false }

local RESOURCE = GetCurrentResourceName()
local COLLATE = 'utf8mb4_unicode_ci'

local function col(name, sqlType, nullable, extra)
    return { name = name, type = sqlType, nullable = nullable == true, extra = extra or '' }
end

DB.TABLES = {
    {
        name = 'skulrag_races_settings',
        primary = { 'key' },
        columns = {
            col('key', 'varchar(64)', false),
            col('value', 'text', true),
        },
        indexes = {},
    },
    {
        name = 'skulrag_races_managers',
        primary = { 'identifier' },
        columns = {
            col('identifier', 'varchar(64)', false),
            col('label', 'varchar(64)', true),
            col('created_at', 'bigint', false, 'DEFAULT 0'),
        },
        indexes = {},
    },
    {
        name = 'skulrag_races_profiles',
        primary = { 'id' },
        columns = {
            col('id', 'int', false, 'AUTO_INCREMENT'),
            col('identifier', 'varchar(64)', false),
            col('mode', 'varchar(10)', false),
            col('pseudo', 'varchar(32)', false),
            col('created_at', 'bigint', false, 'DEFAULT 0'),
            col('banned_until', 'bigint', true),
            col('banned_permanent', 'tinyint', false, 'DEFAULT 0'),
            col('ban_reason', 'varchar(255)', true),
        },
        indexes = {
            { name = 'uniq_identifier_mode', columns = { 'identifier', 'mode' }, unique = true },
            { name = 'uniq_mode_pseudo', columns = { 'mode', 'pseudo' }, unique = true },
        },
    },
    {
        name = 'skulrag_races_routes',
        primary = { 'id' },
        columns = {
            col('id', 'int', false, 'AUTO_INCREMENT'),
            col('mode', 'varchar(10)', false),
            col('owner', 'varchar(64)', false),
            col('name', 'varchar(64)', false),
            col('start_point', 'text', true),
            col('checkpoints', 'longtext', true),
            col('validated', 'tinyint', false, 'DEFAULT 0'),
            col('created_at', 'bigint', false, 'DEFAULT 0'),
            col('updated_at', 'bigint', false, 'DEFAULT 0'),
        },
        indexes = {
            { name = 'idx_owner_mode', columns = { 'owner', 'mode' } },
            { name = 'idx_mode', columns = { 'mode' } },
        },
    },
    {
        name = 'skulrag_races_events',
        primary = { 'id' },
        columns = {
            col('id', 'int', false, 'AUTO_INCREMENT'),
            col('mode', 'varchar(10)', false),
            col('route_id', 'int', true),
            col('route_name', 'varchar(64)', false),
            col('route_data', 'longtext', true),
            col('organizer', 'varchar(64)', false),
            col('organizer_pseudo', 'varchar(32)', true),
            col('race_type', 'varchar(10)', false),
            col('laps', 'int', false, 'DEFAULT 1'),
            col('max_participants', 'int', true),
            col('points_min_place', 'int', false, 'DEFAULT 1'),
            col('cashprize_total', 'bigint', false, 'DEFAULT 0'),
            col('scheduled_at', 'bigint', false),
            col('status', 'varchar(16)', false, "DEFAULT 'scheduled'"),
            col('started_at', 'bigint', true),
            col('go_at', 'bigint', true),
            col('finished_at', 'bigint', true),
            col('created_at', 'bigint', false, 'DEFAULT 0'),
        },
        indexes = {
            { name = 'idx_mode_status', columns = { 'mode', 'status' } },
            { name = 'idx_organizer', columns = { 'organizer' } },
        },
    },
    {
        name = 'skulrag_races_entries',
        primary = { 'id' },
        columns = {
            col('id', 'int', false, 'AUTO_INCREMENT'),
            col('race_id', 'int', false),
            col('profile_id', 'int', false),
            col('identifier', 'varchar(64)', false),
            col('registered_at', 'bigint', false, 'DEFAULT 0'),
            col('status', 'varchar(16)', false, "DEFAULT 'registered'"),
            col('position', 'int', true),
            col('total_time', 'int', false, 'DEFAULT 0'),
            col('best_lap', 'int', true),
            col('points', 'int', false, 'DEFAULT 0'),
            col('prize', 'bigint', false, 'DEFAULT 0'),
        },
        indexes = {
            { name = 'uniq_race_profile', columns = { 'race_id', 'profile_id' }, unique = true },
            { name = 'idx_profile', columns = { 'profile_id' } },
            { name = 'idx_identifier', columns = { 'identifier' } },
        },
    },
    {
        name = 'skulrag_races_cashprizes',
        primary = { 'id' },
        columns = {
            col('id', 'int', false, 'AUTO_INCREMENT'),
            col('race_id', 'int', false),
            col('position', 'int', false),
            col('amount', 'bigint', false),
        },
        indexes = {
            { name = 'idx_race', columns = { 'race_id' } },
        },
    },
}

local function log(msg) print(('[^5%s^7] %s'):format(RESOURCE, msg)) end
local function warn(msg) print(('[^3%s^7] ^3%s^7'):format(RESOURCE, msg)) end
local function err(msg) print(('[^1%s^7] ^1%s^7'):format(RESOURCE, msg)) end

local function quoteList(list)
    local out = {}
    for i, c in ipairs(list) do out[i] = ('`%s`'):format(c) end
    return table.concat(out, ', ')
end

local function columnDefinition(c)
    local def = ('`%s` %s %s'):format(c.name, c.type:upper(), c.nullable and 'NULL' or 'NOT NULL')
    if c.extra ~= '' then def = def .. ' ' .. c.extra end
    return def
end

local function createStatement(t)
    local parts = {}
    for _, c in ipairs(t.columns) do parts[#parts + 1] = columnDefinition(c) end
    parts[#parts + 1] = ('PRIMARY KEY (%s)'):format(quoteList(t.primary))
    for _, idx in ipairs(t.indexes) do
        parts[#parts + 1] = ('%sINDEX `%s` (%s)'):format(idx.unique and 'UNIQUE ' or '', idx.name, quoteList(idx.columns))
    end
    return ('CREATE TABLE IF NOT EXISTS `%s` (\n  %s\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=%s'):format(
        t.name, table.concat(parts, ',\n  '), COLLATE)
end
DB.createStatement = createStatement

--- MySQL 8 hides integer display widths ("int"), MariaDB shows them ("int(11)").
local function normalizeType(t)
    t = (t or ''):lower():gsub('%s+unsigned', '')
    t = t:gsub('^(%a*int)%(%d+%)', '%1')
    return t
end
DB.normalizeType = normalizeType

local function checkTable(dbName, t)
    local rows = MySQL.query.await([[
        SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
    ]], { dbName, t.name }) or {}

    local existing = {}
    for _, r in ipairs(rows) do existing[r.COLUMN_NAME] = r end

    local problems = 0
    for _, c in ipairs(t.columns) do
        local current = existing[c.name]
        local statement
        if not current then
            warn(('  %s: missing column "%s", adding it'):format(t.name, c.name))
            statement = ('ALTER TABLE `%s` ADD COLUMN %s'):format(t.name, columnDefinition(c))
        elseif normalizeType(current.COLUMN_TYPE) ~= c.type or (current.IS_NULLABLE == 'YES') ~= c.nullable then
            warn(('  %s: column "%s" is %s %s, expected %s %s, fixing it'):format(t.name, c.name,
                current.COLUMN_TYPE, current.IS_NULLABLE == 'YES' and 'NULL' or 'NOT NULL',
                c.type, c.nullable and 'NULL' or 'NOT NULL'))
            statement = ('ALTER TABLE `%s` MODIFY COLUMN %s'):format(t.name, columnDefinition(c))
        end
        if statement then
            problems = problems + 1
            local ok, e = pcall(MySQL.query.await, statement)
            if not ok then
                err(('  %s: unable to fix column "%s": %s'):format(t.name, c.name, tostring(e)))
                return false
            end
        end
    end

    local idxRows = MySQL.query.await([[
        SELECT DISTINCT INDEX_NAME
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
    ]], { dbName, t.name }) or {}
    local indexes = {}
    for _, r in ipairs(idxRows) do indexes[r.INDEX_NAME] = true end

    if not indexes.PRIMARY then
        problems = problems + 1
        warn(('  %s: missing primary key, adding it'):format(t.name))
        local ok, e = pcall(MySQL.query.await, ('ALTER TABLE `%s` ADD PRIMARY KEY (%s)'):format(t.name, quoteList(t.primary)))
        if not ok then
            err(('  %s: unable to add primary key: %s'):format(t.name, tostring(e)))
            return false
        end
    end

    for _, idx in ipairs(t.indexes) do
        if not indexes[idx.name] then
            problems = problems + 1
            warn(('  %s: missing index "%s", adding it'):format(t.name, idx.name))
            local ok, e = pcall(MySQL.query.await, ('ALTER TABLE `%s` ADD %sINDEX `%s` (%s)'):format(
                t.name, idx.unique and 'UNIQUE ' or '', idx.name, quoteList(idx.columns)))
            if not ok then
                err(('  %s: unable to add index "%s": %s'):format(t.name, idx.name, tostring(e)))
                return false
            end
        end
    end

    log(('  ^2OK^7 %s%s'):format(t.name, problems > 0 and (' (%d fix(es) applied)'):format(problems) or ''))
    return true
end

local function seedSettings()
    local pin = MySQL.scalar.await('SELECT `value` FROM `skulrag_races_settings` WHERE `key` = ?', { 'illegal_pin' })
    if not pin then
        local default = RaceLogic.validatePin(ServerConfig.DefaultPin, Config.Illegal) or '0000'
        MySQL.insert.await('INSERT INTO `skulrag_races_settings` (`key`, `value`) VALUES (?, ?)', { 'illegal_pin', default })
        log('  illegal PIN initialised from config')
    end
end

local readyCallbacks = {}

--- Runs `cb` once the schema is ready (immediately if it already is).
function DB.onReady(cb)
    if DB.ready then
        CreateThread(cb)
    else
        readyCallbacks[#readyCallbacks + 1] = cb
    end
end

function DB.awaitReady(timeoutMs)
    local deadline = GetGameTimer() + (timeoutMs or 15000)
    while not DB.ready and not DB.failed and GetGameTimer() < deadline do Wait(100) end
    return DB.ready
end

MySQL.ready(function()
    log('checking database schema...')
    local row = MySQL.single.await('SELECT DATABASE() AS db')
    local dbName = row and row.db
    if not dbName then
        DB.failed = true
        err('unable to detect the active database, resource disabled')
        return
    end

    for _, t in ipairs(DB.TABLES) do
        local ok, e = pcall(MySQL.query.await, createStatement(t))
        if not ok then
            DB.failed = true
            err(('CREATE TABLE %s failed: %s'):format(t.name, tostring(e)))
            return
        end
        if not checkTable(dbName, t) then
            DB.failed = true
            err(('integrity check of %s failed, resource disabled'):format(t.name))
            return
        end
    end

    seedSettings()
    DB.ready = true
    log('^2database ready^7')
    for _, cb in ipairs(readyCallbacks) do CreateThread(cb) end
    readyCallbacks = {}
end)
