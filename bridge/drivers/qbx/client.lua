if IsDuplicityVersion() then return end

-- Qbox (qbx_core) client driver.

Bridge.register('qbx', {
    resource = 'qbx_core',

    isPlayerLoaded = function()
        return LocalPlayer.state.isLoggedIn == true
    end,

    notify = function(message, kind, duration)
        exports.qbx_core:Notify(message, kind or 'inform', duration or 5000)
    end,

    onPlayerLoaded = function(cb)
        AddEventHandler('QBCore:Client:OnPlayerLoaded', cb)
    end,

    onPlayerUnloaded = function(cb)
        RegisterNetEvent('QBCore:Client:OnPlayerUnload', cb)
    end,
})
