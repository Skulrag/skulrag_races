ClientUtils = {}

local function hexToRgb(hex)
    hex = (hex or ''):gsub('#', '')
    if #hex == 3 then hex = hex:gsub('.', '%0%0') end
    local r, g, b = tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16), tonumber(hex:sub(5, 6), 16)
    if not r or not g or not b then return 34, 197, 94 end
    return r, g, b
end

ClientUtils.accent = { hexToRgb(Config.UI.accentColor) }

--- Player (or vehicle) position snapped to the ground, with heading.
function ClientUtils.getPosition()
    local ped = PlayerPedId()
    local entity = ped
    local vehicle = GetVehiclePedIsIn(ped, false)
    if vehicle ~= 0 then entity = vehicle end
    local c = GetEntityCoords(entity)
    local z = c.z
    local found, groundZ = GetGroundZFor_3dCoord(c.x, c.y, c.z + 1.0, false)
    if found and math.abs(groundZ - c.z) < 5.0 then z = groundZ end
    return { x = c.x, y = c.y, z = z, h = GetEntityHeading(entity) }
end

function ClientUtils.drawText3D(x, y, z, text, scale)
    local onScreen, sx, sy = GetScreenCoordFromWorldCoord(x, y, z)
    if not onScreen then return end
    local cam = GetFinalRenderedCamCoord()
    local dist = #(cam - vector3(x, y, z))
    local s = (scale or 1.0) * math.max(0.25, math.min(1.2, 12.0 / math.max(dist, 1.0)))
    SetTextScale(0.0, 0.55 * s)
    SetTextFont(4)
    SetTextProportional(true)
    SetTextColour(255, 255, 255, 235)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(sx, sy)
end

function ClientUtils.setGpsRoute(points, color)
    ClearGpsMultiRoute()
    if not points or #points == 0 then return end
    StartGpsMultiRoute(color or 2, false, true)
    for _, p in ipairs(points) do AddPointToGpsMultiRoute(p.x, p.y, p.z) end
    SetGpsMultiRouteRender(true)
end

function ClientUtils.clearGpsRoute()
    SetGpsMultiRouteRender(false)
    ClearGpsMultiRoute()
end

function ClientUtils.addBlip(p, sprite, color, scale, label, number)
    local blip = AddBlipForCoord(p.x, p.y, p.z)
    SetBlipSprite(blip, sprite or 1)
    SetBlipColour(blip, color or 2)
    SetBlipScale(blip, scale or 0.8)
    SetBlipAsShortRange(blip, false)
    if number then ShowNumberOnBlip(blip, number) end
    if label then
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName(label)
        EndTextCommandSetBlipName(blip)
    end
    return blip
end

function ClientUtils.removeBlips(list)
    for _, b in ipairs(list or {}) do
        if DoesBlipExist(b) then RemoveBlip(b) end
    end
end

function ClientUtils.formatTime(ms)
    ms = math.max(0, math.floor(ms or 0))
    return ('%02d:%02d.%03d'):format(ms // 60000, (ms // 1000) % 60, ms % 1000)
end

function ClientUtils.ordinal(n)
    if Config.Locale == 'fr' then return n == 1 and '1er' or (n .. 'e') end
    local suffix = 'th'
    if n % 100 < 11 or n % 100 > 13 then
        suffix = ({ 'st', 'nd', 'rd' })[n % 10] or 'th'
    end
    return n .. suffix
end
