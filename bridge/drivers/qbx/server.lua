if not IsDuplicityVersion() then return end

-- Qbox (qbx_core) server driver. Inventory checks go through ox_inventory (Qbox default inventory).

local function getPlayer(src)
    return exports.qbx_core:GetPlayer(src)
end

Bridge.register('qbx', {
    resource = 'qbx_core',

    --- Unique & persistent character identifier.
    getIdentifier = function(src)
        local player = getPlayer(src)
        return player and player.PlayerData and player.PlayerData.citizenid or nil
    end,

    getSourceFromIdentifier = function(identifier)
        local player = exports.qbx_core:GetPlayerByCitizenId(identifier)
        return player and player.PlayerData and player.PlayerData.source or nil
    end,

    isPlayerLoaded = function(src)
        return getPlayer(src) ~= nil
    end,

    hasItem = function(src, item)
        if not item then return true end
        if GetResourceState('ox_inventory') == 'started' then
            return (exports.ox_inventory:GetItemCount(src, item) or 0) > 0
        end
        local player = getPlayer(src)
        if player and player.Functions and player.Functions.GetItemByName then
            local data = player.Functions.GetItemByName(item)
            return data ~= nil and (data.amount or data.count or 0) > 0
        end
        return false
    end,

    --- @param kind 'success'|'error'|'inform'|'warning'
    notify = function(src, message, kind, duration)
        exports.qbx_core:Notify(src, message, kind or 'inform', duration or 5000)
    end,
})
