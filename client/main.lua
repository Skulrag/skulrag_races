-- Tablet (NUI) management.

local isOpen = false
local tabletProp = nil

-- Actions that need the player's position: it is captured client side and sent with the request.
local POSITION_ACTIONS = {
    ['route:setStart'] = true,
    ['route:addCheckpoint'] = true,
    ['route:moveCheckpoint'] = true,
}

local function startAnimation()
    if not Config.Tablet.animation then return end
    local ped = PlayerPedId()
    if IsPedInAnyVehicle(ped, false) then return end
    local dict, anim, model = 'amb@code_human_in_bus_passenger_idles@female@tablet@base', 'base', GetHashKey('prop_cs_tablet')
    lib.requestAnimDict(dict)
    lib.requestModel(model)
    tabletProp = CreateObject(model, 0.0, 0.0, 0.0, true, true, false)
    AttachEntityToEntity(tabletProp, ped, GetPedBoneIndex(ped, 60309), 0.03, 0.002, -0.0, 10.0, 160.0, 0.0,
        true, false, false, false, 2, true)
    TaskPlayAnim(ped, dict, anim, 3.0, 3.0, -1, 49, 0, false, false, false)
    SetModelAsNoLongerNeeded(model)
    RemoveAnimDict(dict)
end

local function stopAnimation()
    if tabletProp then
        DeleteEntity(tabletProp)
        tabletProp = nil
        StopAnimTask(PlayerPedId(), 'amb@code_human_in_bus_passenger_idles@female@tablet@base', 'base', 1.0)
    end
end

local function open()
    if isOpen then return end
    if not Bridge.isPlayerLoaded then
        return print('^1[skulrag_races] no framework driver loaded, check the first error in the F8 console^7')
    end
    if not Bridge.isPlayerLoaded() then return end
    isOpen = true
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'open', data = { previewRouteId = Preview.activeId() } })
    startAnimation()
end

local function close()
    if not isOpen then return end
    isOpen = false
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
    stopAnimation()
end

exports('openTablet', open)
exports('closeTablet', close)
exports('isTabletOpen', function() return isOpen end)

if Config.Tablet.command then
    RegisterCommand(Config.Tablet.command, open, false)
    if Config.Tablet.keybind then
        RegisterKeyMapping(Config.Tablet.command, 'Races tablet', 'keyboard', Config.Tablet.keybind)
    end
end

RegisterNUICallback('close', function(_, cb)
    close()
    cb(true)
end)

RegisterNUICallback('rpc', function(body, cb)
    local name, data = body and body.name, body and body.data or {}
    if type(name) ~= 'string' then return cb({ ok = false, error = 'unknown_action' }) end
    if POSITION_ACTIONS[name] then data.pos = ClientUtils.getPosition() end

    local result = lib.callback.await('skulrag_races:rpc', false, name, data)
    if not result then return cb({ ok = false, error = 'internal' }) end

    if result.ok and name:sub(1, 6) == 'route:' then
        if name == 'route:delete' then
            if Preview.activeId() == data.id then Preview.stop() end
        elseif type(result.data) == 'table' and result.data.checkpoints then
            Preview.update(result.data)
        end
    end
    cb(result)
end)

RegisterNUICallback('preview', function(body, cb)
    local route = body and body.route
    if route and Race.active then
        return cb({ ok = false, error = 'preview_racing' })
    end
    if route and route.start then
        Preview.start(route)
    else
        Preview.stop()
    end
    cb({ ok = true, data = { activeId = Preview.activeId() } })
end)

RegisterNetEvent('skulrag_races:client:racesChanged', function(mode)
    if isOpen then SendNUIMessage({ action = 'racesChanged', data = mode }) end
end)

-- Opening the tablet from an item: see README (ox_inventory `client.export = 'skulrag_races.openTablet'`).

local function onReady()
    TriggerServerEvent('skulrag_races:server:playerReady')
end

Bridge.onPlayerLoaded(onReady)
Bridge.onPlayerUnloaded(function()
    close()
    Preview.stop(true)
end)

CreateThread(function()
    if Bridge.isPlayerLoaded() then onReady() end
end)

AddEventHandler('onResourceStop', function(res)
    if res == GetCurrentResourceName() then
        stopAnimation()
        if isOpen then SetNuiFocus(false, false) end
    end
end)
