ServerConfig = {}

-- Initial PIN of the illegal section. Only used to seed the database on first start;
-- afterwards the PIN is managed in-game by a manager (Gestion > Modération).
ServerConfig.DefaultPin = '0000'

-- Admin command `racesadmin` is restricted: allowed from the server console, or for players with
-- the ACE `command.racesadmin` (e.g. add_ace group.admin command.racesadmin allow).
