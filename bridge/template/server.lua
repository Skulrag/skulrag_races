if not IsDuplicityVersion() then return end

-- TEMPLATE server driver. Copy this folder to bridge/drivers/<your_framework>/ and rename 'myframework'.
-- Then add bridge/drivers/<your_framework>/client.lua and server.lua to fxmanifest.lua (next to the qbx ones).

Bridge.register('myframework', {
    -- Name of the framework resource, used by Config.Framework = 'auto'.
    resource = 'my_framework_core',

    -- Optional: called once when the driver is selected.
    init = function() end,

    --- @return string|nil unique and persistent character identifier
    getIdentifier = function(src) return nil end,

    --- @return number|nil player server id if the character is online
    getSourceFromIdentifier = function(identifier) return nil end,

    --- @return boolean
    isPlayerLoaded = function(src) return false end,

    --- @return boolean true if the player owns at least one `item`
    hasItem = function(src, item) return false end,

    --- @param kind 'success'|'error'|'inform'|'warning'
    notify = function(src, message, kind, duration) end,
})
