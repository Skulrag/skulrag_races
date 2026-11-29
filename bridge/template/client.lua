if IsDuplicityVersion() then return end

-- TEMPLATE client driver. See bridge/template/server.lua.

Bridge.register('myframework', {
    resource = 'my_framework_core',

    init = function() end,

    --- @return boolean true once the character is selected / spawned
    isPlayerLoaded = function() return false end,

    notify = function(message, kind, duration) end,

    --- cb() must be called each time the character is loaded
    onPlayerLoaded = function(cb) end,

    --- cb() must be called each time the character is unloaded (logout / character switch)
    onPlayerUnloaded = function(cb) end,
})
