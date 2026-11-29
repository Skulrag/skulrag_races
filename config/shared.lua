Config = {}

-- Framework driver to use: 'auto' or the name of a driver in bridge/drivers (e.g. 'qbx').
-- 'auto' picks the first driver whose framework resource exists on the server.
Config.Framework = 'auto'

-- 'fr' or 'en' (Lua notifications + tablet UI)
Config.Locale = 'fr'

Config.Debug = false

Config.Tablet = {
    command = 'races',          -- chat command to open the tablet (false to disable)
    keybind = false,            -- e.g. 'F7' (false to disable). Players can rebind it in GTA settings.
    animation = true,           -- tablet prop + animation while the UI is open
}

Config.UI = {
    -- Main accent color. Every shade (50 → 950) is derived from it by the UI.
    -- Replace with any hex color (e.g. '#3b82f6' for blue) to re-theme the whole tablet.
    accentColor = '#22c55e',
    legalDomain = 'races.ls',
    illegalDomain = 'ghost-races.onion',
}

Config.Illegal = {
    -- Item required to see the "Courses fantômes" button. false = no item needed, button always shown.
    accessItem = 'ghost_usb',
    -- Minutes the illegal section stays unlocked after a correct PIN (refreshed on every action).
    unlockMinutes = 10,
    -- Wrong PIN attempts allowed before a temporary lockout.
    maxPinAttempts = 3,
    pinLockoutSeconds = 60,
    pinMinLength = 4,
    pinMaxLength = 8,
}

Config.Profiles = {
    pseudoMinLength = 3,
    pseudoMaxLength = 20,
}

Config.Routes = {
    maxPerPlayer = 10,          -- legal routes per player
    maxIllegal = 50,            -- total illegal routes (shared between managers)
    nameMaxLength = 40,
    maxCheckpoints = 100,
}

Config.Races = {
    maxLaps = 50,
    maxParticipants = 64,       -- hard upper bound for the "max participants" field
    maxCashprizeLines = 20,
    maxCashprizeAmount = 100000000,
    countdownSeconds = 3,
    checkpointRadius = 12.0,    -- client side trigger radius (meters)
    -- Server side anti-cheat: distance tolerance between the player and the checkpoint he claims to pass.
    -- Requires OneSync. Set to false to disable the server-side distance check.
    serverDistanceTolerance = 40.0,
    freezeDuringCountdown = true,
    freezeRadius = 60.0,        -- only freeze players near the start line
}

Config.History = {
    pageSize = 10,
}
