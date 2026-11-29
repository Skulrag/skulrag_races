-- Selects the active driver and exposes its functions directly on `Bridge`
-- (Bridge.getIdentifier(src), Bridge.notify(...), ...).

local function pickDriver()
    local wanted = Config.Framework or 'auto'
    if wanted ~= 'auto' then
        return wanted, Bridge.drivers[wanted]
    end
    for name, impl in pairs(Bridge.drivers) do
        if impl.resource and GetResourceState(impl.resource) ~= 'missing' then
            return name, impl
        end
    end
    return nil, nil
end

local name, impl = pickDriver()
if not impl then
    error(('[skulrag_races] no framework driver found (Config.Framework = "%s"). Available: %s'):format(
        tostring(Config.Framework), json.encode((function()
            local list = {}
            for n in pairs(Bridge.drivers) do list[#list + 1] = n end
            return list
        end)())))
end

Bridge.name = name
for k, v in pairs(impl) do
    if type(v) == 'function' then
        Bridge[k] = v
    end
end

if impl.init then impl.init() end
