fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'Skulrag <skulragpro@gmail.com>'
description 'Skulrag races: races tablet (routes, planning, ghost races with PIN, history, profiles)'
version '2.1.0'

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/assets/*',
}

shared_scripts {
    '@ox_lib/init.lua',
    'config/shared.lua',
    'shared/locale.lua',
    'shared/logic.lua',
    'bridge/registry.lua',
}

client_scripts {
    'bridge/drivers/qbx/client.lua',
    'bridge/loader.lua',
    'client/utils.lua',
    'client/preview.lua',
    'client/race.lua',
    'client/main.lua',
}

server_scripts {
    '@oxmysql/lib/MySQL.lua',
    'config/server.lua',
    'bridge/drivers/qbx/server.lua',
    'bridge/loader.lua',
    'server/db.lua',
    'server/main.lua',
    'server/profiles.lua',
    'server/routes.lua',
    'server/races.lua',
    'server/history.lua',
    'server/session.lua',
}

escrow_ignore {
    'config/*.lua',
    'bridge/**/*.lua',
    'shared/locale.lua',
}

dependencies {
    'ox_lib',
    'oxmysql',
}