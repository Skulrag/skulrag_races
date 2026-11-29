-- Persistent route preview: every checkpoint is drawn at once (passing through them does nothing),
-- with its number in 3D text, blips and a GPS route. Used by the route detail page.

Preview = { route = nil }

local blips = {}
local DRAW_DISTANCE = 300.0

local function clear()
    ClientUtils.removeBlips(blips)
    blips = {}
    ClientUtils.clearGpsRoute()
end

local function build(route)
    clear()
    local gps = {}
    if route.start then
        blips[#blips + 1] = ClientUtils.addBlip(route.start, 38, 0, 0.9, L('start_label'))
        gps[#gps + 1] = route.start
    end
    for i, cp in ipairs(route.checkpoints or {}) do
        blips[#blips + 1] = ClientUtils.addBlip(cp, 1, 2, 0.75, ('#%d'):format(i), i)
        gps[#gps + 1] = cp
    end
    ClientUtils.setGpsRoute(gps, 2)
end

local function drawPoint(p, label, isStart, nextPoint)
    local r, g, b = table.unpack(ClientUtils.accent)
    local radius = Config.Races.checkpointRadius
    DrawMarker(1, p.x, p.y, p.z - 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, radius * 2.0, radius * 2.0, 3.0,
        r, g, b, 60, false, false, 2, false, nil, nil, false)
    if isStart then
        DrawMarker(4, p.x, p.y, p.z + 4.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 3.0, 3.0, 3.0,
            255, 255, 255, 220, false, true, 2, false, nil, nil, false)
    else
        DrawMarker(21, p.x, p.y, p.z + 4.0, 0.0, 0.0, 0.0, 0.0, 180.0, 0.0, 2.5, 2.5, 2.5,
            r, g, b, 220, true, true, 2, false, nil, nil, false)
    end
    ClientUtils.drawText3D(p.x, p.y, p.z + 6.5, label, 1.4)
    if nextPoint then
        DrawLine(p.x, p.y, p.z + 0.5, nextPoint.x, nextPoint.y, nextPoint.z + 0.5, r, g, b, 160)
    end
end

local function loop()
    CreateThread(function()
        while Preview.route do
            local route = Preview.route
            local pos = GetEntityCoords(PlayerPedId())
            local cps = route.checkpoints or {}
            if route.start and #(pos - vector3(route.start.x, route.start.y, route.start.z)) < DRAW_DISTANCE then
                drawPoint(route.start, L('start_label'), true, cps[1])
            end
            for i, cp in ipairs(cps) do
                if #(pos - vector3(cp.x, cp.y, cp.z)) < DRAW_DISTANCE then
                    drawPoint(cp, ('#%d'):format(i), false, cps[i + 1])
                end
            end
            Wait(0)
        end
    end)
end

function Preview.start(route)
    local wasActive = Preview.route ~= nil
    Preview.route = route
    build(route)
    if not wasActive then loop() end
    Bridge.notify(L('preview_on', route.name or ''), 'inform')
end

function Preview.update(route)
    if Preview.route and route and Preview.route.id == route.id then
        Preview.route = route
        build(route)
    end
end

function Preview.stop(silent)
    if not Preview.route then return end
    Preview.route = nil
    clear()
    if not silent then Bridge.notify(L('preview_off'), 'inform') end
end

function Preview.activeId()
    return Preview.route and Preview.route.id or nil
end

AddEventHandler('onResourceStop', function(res)
    if res == GetCurrentResourceName() then Preview.stop(true) end
end)
