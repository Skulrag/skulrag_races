-- Admin commands (server console, or players with the ACE `command.racesadmin`).
--   racesadmin manager add <identifier> [label]
--   racesadmin manager remove <identifier>
--   racesadmin manager list
--   racesadmin pin <newPin>

local function reply(src, msg)
    if src == 0 then
        print(('[skulrag_races] %s'):format(msg))
    else
        Bridge.notify(src, msg, 'inform', 8000)
    end
end

local function addManager(identifier, label)
    MySQL.insert.await([[
        INSERT INTO `skulrag_races_managers` (`identifier`, `label`, `created_at`) VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE `label` = VALUES(`label`)
    ]], { identifier, label, Utils.now() })
end

local function removeManager(identifier)
    return (MySQL.update.await('DELETE FROM `skulrag_races_managers` WHERE `identifier` = ?', { identifier }) or 0) > 0
end

RegisterCommand('racesadmin', function(src, args)
    if not DB.awaitReady(5000) then return reply(src, 'database not ready') end
    local sub, action, value = args[1], args[2], args[3]

    if sub == 'manager' and action == 'add' and value then
        addManager(value, args[4] and table.concat(args, ' ', 4) or nil)
        return reply(src, ('manager %s added'):format(value))
    elseif sub == 'manager' and action == 'remove' and value then
        return reply(src, removeManager(value) and ('manager %s removed'):format(value) or 'unknown manager')
    elseif sub == 'manager' and action == 'list' then
        local rows = MySQL.query.await('SELECT `identifier`, `label` FROM `skulrag_races_managers`') or {}
        if #rows == 0 then return reply(src, 'no manager') end
        for _, r in ipairs(rows) do reply(src, ('%s %s'):format(r.identifier, r.label or '')) end
        return
    elseif sub == 'pin' and action then
        local pin, e = RaceLogic.validatePin(action, Config.Illegal)
        if not pin then return reply(src, 'invalid pin: ' .. e) end
        Access.setPin(pin)
        return reply(src, 'illegal PIN updated')
    end

    reply(src, 'usage: racesadmin manager add <identifier> [label] | manager remove <identifier> | manager list | pin <newPin>')
end, true)

exports('isManager', function(identifier) return Access.isManager(identifier) end)
exports('addManager', function(identifier, label) addManager(identifier, label) end)
exports('removeManager', function(identifier) return removeManager(identifier) end)
