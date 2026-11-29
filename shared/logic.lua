-- Pure logic shared by server & client. No FiveM natives here so it can be unit tested (see tests/).
RaceLogic = {}

local function isInt(v)
    return type(v) == 'number' and v == v and v ~= math.huge and v ~= -math.huge and math.floor(v) == v
end

function RaceLogic.toInt(v)
    if type(v) == 'string' and v:match('^%s*%-?%d+%s*$') then v = tonumber(v) end
    if isInt(v) then return math.floor(v) end
    return nil
end

function RaceLogic.trim(s)
    if type(s) ~= 'string' then return nil end
    return (s:gsub('^%s+', ''):gsub('%s+$', ''))
end

--- Points earned for a position.
--- Max score = number of participants; 1st gets N, 2nd N-1, ... down to `minPlace`; others get 0.
function RaceLogic.computePoints(participantCount, position, minPlace)
    if not isInt(participantCount) or participantCount < 1 then return 0 end
    if not isInt(position) or position < 1 or position > participantCount then return 0 end
    if not isInt(minPlace) or minPlace < 1 or position > minPlace then return 0 end
    return participantCount - position + 1
end

function RaceLogic.cashprizeTotal(cashprizes)
    local total = 0
    for _, c in ipairs(cashprizes or {}) do
        total = total + (tonumber(c.amount) or 0)
    end
    return total
end

function RaceLogic.prizeForPosition(cashprizes, position)
    if not position then return 0 end
    for _, c in ipairs(cashprizes or {}) do
        if tonumber(c.position) == position then return tonumber(c.amount) or 0 end
    end
    return 0
end

--- Final ranking.
--- entries: { { id, finished = bool, totalTime = ms, bestLap = ms? }, ... }
--- Finished entries are ranked by total time (ties keep finish order via `finishOrder`).
--- Unfinished entries (DNF) get no position, a time of 0, no points and no prize.
function RaceLogic.rankResults(entries, minPlace, cashprizes)
    local participantCount = #entries
    local finished, dnf = {}, {}
    for _, e in ipairs(entries) do
        if e.finished then finished[#finished + 1] = e else dnf[#dnf + 1] = e end
    end
    table.sort(finished, function(a, b)
        if a.totalTime ~= b.totalTime then return a.totalTime < b.totalTime end
        return (a.finishOrder or 0) < (b.finishOrder or 0)
    end)

    local results = {}
    for i, e in ipairs(finished) do
        results[#results + 1] = {
            id = e.id,
            status = 'finished',
            position = i,
            totalTime = e.totalTime,
            bestLap = e.bestLap,
            points = RaceLogic.computePoints(participantCount, i, minPlace),
            prize = RaceLogic.prizeForPosition(cashprizes, i),
        }
    end
    for _, e in ipairs(dnf) do
        results[#results + 1] = {
            id = e.id,
            status = 'dnf',
            position = nil,
            totalTime = 0,
            bestLap = nil,
            points = 0,
            prize = 0,
        }
    end
    return results
end

--- Ordered list of points a racer must pass.
--- sprint: #1 .. #N (the last checkpoint is the finish line)
--- lap: (#1 .. #N, start) * laps (the start point closes every lap and is the finish line)
function RaceLogic.buildSequence(route, raceType, laps)
    local seq = {}
    local cps = route and route.checkpoints or {}
    if #cps == 0 or not route.start then return seq end

    if raceType == 'lap' then
        laps = math.max(1, RaceLogic.toInt(laps) or 1)
        for lap = 1, laps do
            for i, cp in ipairs(cps) do
                seq[#seq + 1] = { x = cp.x, y = cp.y, z = cp.z, number = i, lap = lap, kind = 'checkpoint' }
            end
            seq[#seq + 1] = {
                x = route.start.x, y = route.start.y, z = route.start.z,
                number = 0, lap = lap, kind = lap == laps and 'finish' or 'lap',
            }
        end
    else
        for i, cp in ipairs(cps) do
            seq[#seq + 1] = { x = cp.x, y = cp.y, z = cp.z, number = i, lap = 1, kind = i == #cps and 'finish' or 'checkpoint' }
        end
    end
    return seq
end

local function dist(a, b)
    local dx, dy, dz = a.x - b.x, a.y - b.y, (a.z or 0) - (b.z or 0)
    return math.sqrt(dx * dx + dy * dy + dz * dz)
end
RaceLogic.distance = dist

--- Total race distance in meters (start -> sequence).
function RaceLogic.raceDistance(route, raceType, laps)
    local seq = RaceLogic.buildSequence(route, raceType, laps)
    if #seq == 0 then return 0 end
    local total, prev = 0, route.start
    for _, p in ipairs(seq) do
        total = total + dist(prev, p)
        prev = p
    end
    return total
end

function RaceLogic.isRouteValid(route)
    return route ~= nil and route.start ~= nil and type(route.checkpoints) == 'table' and #route.checkpoints >= 1
end

--- Live ranking: furthest progress first, then earliest to reach it.
--- progress: { { id, seq = passed count, lastPassAt = ms, finished = bool, totalTime = ms } }
function RaceLogic.livePositions(progress)
    local list = {}
    for _, p in ipairs(progress) do list[#list + 1] = p end
    table.sort(list, function(a, b)
        if a.seq ~= b.seq then return a.seq > b.seq end
        if a.lastPassAt ~= b.lastPassAt then return (a.lastPassAt or 0) < (b.lastPassAt or 0) end
        return tostring(a.id) < tostring(b.id)
    end)
    local positions = {}
    for i, p in ipairs(list) do positions[p.id] = i end
    return positions
end

function RaceLogic.isBanned(profile, nowMs)
    if not profile then return false end
    if profile.banned_permanent == 1 or profile.banned_permanent == true then return true end
    local untilMs = tonumber(profile.banned_until)
    return untilMs ~= nil and untilMs > nowMs
end

-- Validation -----------------------------------------------------------------------------------

function RaceLogic.validatePseudo(pseudo, cfg)
    pseudo = RaceLogic.trim(pseudo)
    if not pseudo or pseudo == '' then return nil, 'pseudo_required' end
    local len = utf8 and utf8.len(pseudo) or #pseudo
    if not len or len < cfg.pseudoMinLength or len > cfg.pseudoMaxLength then return nil, 'pseudo_length' end
    if not pseudo:match('^[%w_%-%.]+$') then return nil, 'pseudo_chars' end
    return pseudo
end

function RaceLogic.validatePin(pin, cfg)
    if type(pin) == 'number' then pin = tostring(math.floor(pin)) end
    if type(pin) ~= 'string' then return nil, 'pin_invalid' end
    if not pin:match('^%d+$') or #pin < cfg.pinMinLength or #pin > cfg.pinMaxLength then return nil, 'pin_invalid' end
    return pin
end

function RaceLogic.validateName(name, maxLength)
    name = RaceLogic.trim(name)
    if not name or name == '' then return nil, 'name_required' end
    local len = utf8 and utf8.len(name) or #name
    if not len or len > maxLength then return nil, 'name_length' end
    if name:find('[%c<>]') then return nil, 'name_chars' end
    return name
end

--- Validates and normalizes the "plan a race" form.
--- Returns the normalized table or nil + error code.
function RaceLogic.validatePlan(data, cfg, nowMs)
    if type(data) ~= 'table' then return nil, 'invalid_data' end

    local scheduledAt = tonumber(data.scheduledAt)
    if not scheduledAt then return nil, 'date_required' end
    scheduledAt = math.floor(scheduledAt)
    -- 5 minutes tolerance for clock drift between client and server.
    if scheduledAt < nowMs - 5 * 60 * 1000 then return nil, 'date_past' end

    local raceType = data.type
    if raceType ~= 'sprint' and raceType ~= 'lap' then return nil, 'type_invalid' end

    local laps = 1
    if raceType == 'lap' then
        laps = RaceLogic.toInt(data.laps)
        if not laps or laps < 1 or laps > cfg.maxLaps then return nil, 'laps_invalid' end
    end

    local maxParticipants = nil
    if data.maxParticipants ~= nil and data.maxParticipants ~= '' and data.maxParticipants ~= false then
        maxParticipants = RaceLogic.toInt(data.maxParticipants)
        if not maxParticipants or maxParticipants < 1 or maxParticipants > cfg.maxParticipants then
            return nil, 'max_participants_invalid'
        end
    end

    local minPlace = RaceLogic.toInt(data.pointsMinPlace)
    if not minPlace or minPlace < 1 then return nil, 'min_place_invalid' end
    if maxParticipants and minPlace > maxParticipants then return nil, 'min_place_invalid' end

    local cashprizes, seen = {}, {}
    if data.cashprizes ~= nil and type(data.cashprizes) ~= 'table' then return nil, 'cashprize_invalid' end
    for _, c in ipairs(data.cashprizes or {}) do
        local pos, amount = RaceLogic.toInt(c.position), RaceLogic.toInt(c.amount)
        if not pos or pos < 1 or (maxParticipants and pos > maxParticipants) then return nil, 'cashprize_position_invalid' end
        if not amount or amount < 1 or amount > cfg.maxCashprizeAmount then return nil, 'cashprize_amount_invalid' end
        if seen[pos] then return nil, 'cashprize_duplicate' end
        seen[pos] = true
        cashprizes[#cashprizes + 1] = { position = pos, amount = amount }
    end
    if #cashprizes > cfg.maxCashprizeLines then return nil, 'cashprize_too_many' end
    table.sort(cashprizes, function(a, b) return a.position < b.position end)

    return {
        scheduledAt = scheduledAt,
        type = raceType,
        laps = laps,
        maxParticipants = maxParticipants,
        pointsMinPlace = minPlace,
        cashprizes = cashprizes,
        cashprizeTotal = RaceLogic.cashprizeTotal(cashprizes),
    }
end

--- Validates a list of checkpoint numbers (1-based) against the checkpoint count.
--- Returns a de-duplicated list sorted descending (safe for table.remove).
function RaceLogic.normalizeIndexes(list, count)
    if type(list) ~= 'table' or #list == 0 then return nil, 'checkpoint_selection_empty' end
    local seen, out = {}, {}
    for _, v in ipairs(list) do
        local i = RaceLogic.toInt(v)
        if not i or i < 1 or i > count then return nil, 'checkpoint_not_found' end
        if not seen[i] then
            seen[i] = true
            out[#out + 1] = i
        end
    end
    table.sort(out, function(a, b) return a > b end)
    return out
end

function RaceLogic.sanitizePosition(pos)
    if type(pos) ~= 'table' then return nil end
    local x, y, z, h = tonumber(pos.x), tonumber(pos.y), tonumber(pos.z), tonumber(pos.h) or 0.0
    if not x or not y or not z then return nil end
    if math.abs(x) > 20000 or math.abs(y) > 20000 or z < -500 or z > 3000 then return nil end
    local function r(v) return math.floor(v * 100 + 0.5) / 100 end
    return { x = r(x), y = r(y), z = r(z), h = r(h % 360) }
end

return RaceLogic
