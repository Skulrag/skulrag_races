-- Framework abstraction layer.
-- Every driver in bridge/drivers/<name>/{server,client}.lua calls Bridge.register(name, impl).
-- bridge/loader.lua then selects the active driver according to Config.Framework.

Bridge = {
    drivers = {},
    name = nil,
}

local REQUIRED = IsDuplicityVersion() and {
    'getIdentifier', 'getSourceFromIdentifier', 'hasItem', 'notify', 'isPlayerLoaded',
} or {
    'isPlayerLoaded', 'notify', 'onPlayerLoaded', 'onPlayerUnloaded',
}

--- @param name string driver name (matches Config.Framework)
--- @param impl table must contain `resource` (framework resource name) and the functions of the driver interface
function Bridge.register(name, impl)
    for _, fn in ipairs(REQUIRED) do
        if type(impl[fn]) ~= 'function' then
            error(('[skulrag_races] driver "%s" is missing function "%s"'):format(name, fn))
        end
    end
    Bridge.drivers[name] = impl
end
