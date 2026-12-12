-- Live race on the client: start line during staging, countdown, checkpoints, HUD.
-- The server validates every checkpoint, computes times, positions and results.

Race = { active = nil }

local GPS_LOOKAHEAD = 5
local visuals = { checkpoint = nil, blips = {} }

local function hud(data)
    SendNUIMessage({ action = 'hud', data = data })
end

local function clearVisuals()
    if visuals.checkpoint then
        DeleteCheckpoint(visuals.checkpoint)
        visuals.checkpoint = nil
    end
    ClientUtils.removeBlips(visuals.blips)
    visuals.blips = {}
    ClientUtils.clearGpsRoute()
end

local function nextIndex(state) return state.seq + 1 end

local function hudState(state, extra)
    local nextPoint = state.sequence[nextIndex(state)]
    local data = {
        visible = true,
        raceId = state.id,
        name = state.name,
        ghost = state.ghost,
        phase = state.phase,
        type = state.type,
        lap = nextPoint and nextPoint.lap or state.laps,
        laps = state.laps,
        checkpoint = math.min(nextIndex(state), #state.sequence),
        checkpoints = #state.sequence,
        position = state.position,
        total = state.total,
        bestLap = state.bestLap,
        elapsedMs = state.goLocal and (GetGameTimer() - state.goLocal) or 0,
    }
    for k, v in pairs(extra or {}) do data[k] = v end
    hud(data)
end

local function showCheckpoint(state)
    clearVisuals()
    local idx = nextIndex(state)
    local point = state.sequence[idx]
    if not point then return end
    local after = state.sequence[idx + 1]
    local r, g, b = table.unpack(ClientUtils.accent)
    local radius = Config.Races.checkpointRadius

    local cpType = 0
    if point.kind == 'finish' then
        cpType = 4
    elseif point.kind == 'lap' then
        cpType = 3
    end
    local dir = after or point
    visuals.checkpoint = CreateCheckpoint(cpType, point.x, point.y, point.z, dir.x, dir.y, dir.z, radius,
        r, g, b, 140, 0)
    SetCheckpointCylinderHeight(visuals.checkpoint, 8.0, 8.0, radius)

    visuals.blips[#visuals.blips + 1] = ClientUtils.addBlip(point, point.kind == 'finish' and 38 or 1, 2, 1.0,
        point.kind == 'finish' and L('finish_label') or ('#%d'):format(point.number), point.kind ~= 'finish' and point.number or nil)
    if after then
        local nb = ClientUtils.addBlip(after, after.kind == 'finish' and 38 or 1, 0, 0.6)
        SetBlipAlpha(nb, 160)
        visuals.blips[#visuals.blips + 1] = nb
    end

    local gps = {}
    for i = idx, math.min(#state.sequence, idx + GPS_LOOKAHEAD - 1) do gps[#gps + 1] = state.sequence[i] end
    ClientUtils.setGpsRoute(gps, 2)
end

local function cleanup()
    clearVisuals()
    local state = Race.active
    if state and state.frozen then
        FreezeEntityPosition(state.frozen, false)
    end
    Race.active = nil
    hud({ visible = false })
end

-- Staging: start marker + GPS waypoint to the start line ------------------------------------------

local function stagingLoop(state)
    CreateThread(function()
        local r, g, b = table.unpack(ClientUtils.accent)
        local s = state.route.start
        while Race.active == state and state.phase == 'staging' do
            DrawMarker(1, s.x, s.y, s.z - 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 8.0, 8.0, 2.0, r, g, b, 90,
                false, false, 2, false, nil, nil, false)
            DrawMarker(4, s.x, s.y, s.z + 3.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 3.0, 3.0, 3.0, 255, 255, 255, 220,
                false, true, 2, false, nil, nil, false)
            Wait(0)
        end
    end)
end

local function newState(payload)
    local route = { start = payload.start, checkpoints = payload.checkpoints }
    return {
        id = payload.id,
        ghost = payload.ghost == true,
        name = payload.name,
        type = payload.type,
        laps = payload.laps,
        route = route,
        sequence = RaceLogic.buildSequence(route, payload.type, payload.laps),
        seq = 0,
        phase = 'staging',
        position = nil,
        total = payload.participantsCount,
    }
end

RegisterNetEvent('skulrag_races:client:staging', function(payload)
    if Race.active and Race.active.id ~= payload.id then
        Bridge.notify(L('race_already_active'), 'error')
        return
    end
    if Race.active then cleanup() end
    Preview.stop(true)

    local state = newState(payload)
    Race.active = state
    local s = state.route.start
    visuals.blips[#visuals.blips + 1] = ClientUtils.addBlip(s, 38, 0, 1.0, L('start_label'))
    SetNewWaypoint(s.x, s.y)
    PlaySoundFrontend(-1, 'TIMER_STOP', 'HUD_MINI_GAME_SOUNDSET', true)
    Bridge.notify(L('race_staging', state.name), 'inform', 10000)
    hudState(state)
    stagingLoop(state)
end)

-- Running ---------------------------------------------------------------------------------------

local function freezeIfNearStart(state)
    if not Config.Races.freezeDuringCountdown then return end
    local ped = PlayerPedId()
    local vehicle = GetVehiclePedIsIn(ped, false)
    local entity = vehicle ~= 0 and vehicle or ped
    local s = state.route.start
    if #(GetEntityCoords(entity) - vector3(s.x, s.y, s.z)) <= Config.Races.freezeRadius then
        FreezeEntityPosition(entity, true)
        state.frozen = entity
    end
end

local function raceLoop(state)
    CreateThread(function()
        local radius = Config.Races.checkpointRadius
        while Race.active == state and state.phase == 'running' do
            local point = state.sequence[nextIndex(state)]
            if point and not state.waiting then
                local pos = GetEntityCoords(PlayerPedId())
                if #(pos - vector3(point.x, point.y, point.z)) <= radius then
                    local idx = nextIndex(state)
                    state.seq = idx
                    TriggerServerEvent('skulrag_races:server:pass', state.id, idx)
                    if point.kind == 'finish' then
                        state.waiting = true
                        clearVisuals()
                    else
                        PlaySoundFrontend(-1, 'CHECKPOINT_NORMAL', 'HUD_MINI_GAME_SOUNDSET', true)
                        showCheckpoint(state)
                        hudState(state)
                    end
                end
            end
            Wait(0)
        end
    end)
end

local function countdown(state, ms)
    CreateThread(function()
        local endAt = GetGameTimer() + ms
        local last
        while Race.active == state and GetGameTimer() < endAt do
            local remaining = math.ceil((endAt - GetGameTimer()) / 1000)
            if remaining ~= last then
                last = remaining
                PlaySoundFrontend(-1, '3_2_1', 'HUD_MINI_GAME_SOUNDSET', true)
                hudState(state, { phase = 'countdown', countdown = remaining })
            end
            Wait(50)
        end
        if Race.active ~= state then return end
        if state.frozen then
            FreezeEntityPosition(state.frozen, false)
            state.frozen = nil
        end
        PlaySoundFrontend(-1, 'GO', 'HUD_MINI_GAME_SOUNDSET', true)
        state.phase = 'running'
        state.goLocal = GetGameTimer()
        hudState(state, { go = true })
        showCheckpoint(state)
        raceLoop(state)
    end)
end

RegisterNetEvent('skulrag_races:client:go', function(payload)
    local state = Race.active
    if state and state.id ~= payload.id then
        Bridge.notify(L('race_already_active'), 'error')
        return
    end
    if not state then
        -- Reconnection during a running race.
        Preview.stop(true)
        state = newState(payload)
        Race.active = state
        Bridge.notify(L('race_reconnected', state.name), 'inform')
    end
    clearVisuals()
    state.seq = payload.seq or 0
    state.total = payload.participantsCount or state.total

    if (payload.countdownMs or 0) > 0 then
        state.phase = 'countdown'
        freezeIfNearStart(state)
        countdown(state, payload.countdownMs)
    else
        state.phase = 'running'
        state.goLocal = GetGameTimer() - (payload.elapsedMs or 0)
        showCheckpoint(state)
        hudState(state)
        raceLoop(state)
    end
end)

RegisterNetEvent('skulrag_races:client:progress', function(data)
    local state = Race.active
    if not state or state.id ~= data.raceId then return end
    state.position = data.position
    state.total = data.total
    state.bestLap = data.bestLap
    if state.phase == 'running' then hudState(state) end
end)

RegisterNetEvent('skulrag_races:client:resync', function(data)
    local state = Race.active
    if not state or state.id ~= data.raceId or state.phase ~= 'running' then return end
    state.seq = data.seq
    state.waiting = false
    showCheckpoint(state)
    hudState(state)
end)

RegisterNetEvent('skulrag_races:client:finished', function(data)
    local state = Race.active
    if not state or state.id ~= data.raceId then return end
    state.phase = 'finished'
    clearVisuals()
    PlaySoundFrontend(-1, 'RACE_PLACED', 'HUD_AWARDS', true)
    Bridge.notify(L('race_finished_position', ClientUtils.ordinal(data.position), ClientUtils.formatTime(data.totalTime)),
        'success', 10000)
    hudState(state, { phase = 'finished', position = data.position, totalTime = data.totalTime, bestLap = data.bestLap })
end)

RegisterNetEvent('skulrag_races:client:ended', function(data)
    local state = Race.active
    if data.status == 'dnf' then
        Bridge.notify(L('race_ended_dnf', data.name), 'error', 10000)
    else
        Bridge.notify(L('race_finished_all', data.name), 'success', 8000)
    end
    if state and state.id == data.raceId then
        if state.phase == 'finished' then
            -- Keep the result on screen a few seconds before hiding the HUD.
            SetTimeout(8000, function()
                if Race.active == state then cleanup() end
            end)
        else
            cleanup()
        end
    end
end)

RegisterNetEvent('skulrag_races:client:canceled', function(data)
    Bridge.notify(L('race_canceled', data.name), 'error', 10000)
    if Race.active and Race.active.id == data.raceId then cleanup() end
end)

AddEventHandler('onResourceStop', function(res)
    if res == GetCurrentResourceName() and Race.active then cleanup() end
end)
