loadResourceFile('shared/logic.lua')

local planCfg = { maxLaps = 50, maxParticipants = 64, maxCashprizeLines = 20, maxCashprizeAmount = 100000000 }
local NOW = 1700000000000

describe('computePoints', function()
    it('10 participants, points down to 5th place', function()
        local expected = { 10, 9, 8, 7, 6, 0, 0, 0, 0, 0 }
        for pos = 1, 10 do expect(RaceLogic.computePoints(10, pos, 5)).toBe(expected[pos]) end
    end)
    it('12 participants, points down to 5th place', function()
        local expected = { 12, 11, 10, 9, 8, 0, 0, 0, 0, 0, 0, 0 }
        for pos = 1, 12 do expect(RaceLogic.computePoints(12, pos, 5)).toBe(expected[pos]) end
    end)
    it('DNF (no position) gets 0', function()
        expect(RaceLogic.computePoints(10, nil, 5)).toBe(0)
    end)
    it('min place greater than participants still caps at N', function()
        expect(RaceLogic.computePoints(3, 3, 10)).toBe(1)
        expect(RaceLogic.computePoints(3, 4, 10)).toBe(0)
    end)
end)

describe('rankResults', function()
    local cash = { { position = 1, amount = 5000 }, { position = 2, amount = 2000 } }
    local results = RaceLogic.rankResults({
        { id = 'a', finished = true, totalTime = 90000, finishOrder = 2 },
        { id = 'b', finished = false, totalTime = 0 },
        { id = 'c', finished = true, totalTime = 80000, finishOrder = 1, bestLap = 40000 },
        { id = 'd', finished = false, totalTime = 12345 },
    }, 2, cash)

    it('orders finishers by time then DNF', function()
        expect(results[1].id).toBe('c')
        expect(results[2].id).toBe('a')
        expect(results[3].status).toBe('dnf')
        expect(results[4].status).toBe('dnf')
    end)
    it('uses the total participant count (DNF included) for points', function()
        expect(results[1].points).toBe(4)
        expect(results[2].points).toBe(3)
    end)
    it('DNF have time 0, no position, no points, no prize', function()
        for i = 3, 4 do
            expect(results[i].totalTime).toBe(0)
            expect(results[i].position).toBeNil()
            expect(results[i].points).toBe(0)
            expect(results[i].prize).toBe(0)
        end
    end)
    it('assigns cashprizes by position', function()
        expect(results[1].prize).toBe(5000)
        expect(results[2].prize).toBe(2000)
    end)
    it('ties keep finish order', function()
        local r = RaceLogic.rankResults({
            { id = 'x', finished = true, totalTime = 1000, finishOrder = 2 },
            { id = 'y', finished = true, totalTime = 1000, finishOrder = 1 },
        }, 1, {})
        expect(r[1].id).toBe('y')
    end)
    it('a race where nobody finished only has DNF', function()
        local r = RaceLogic.rankResults({ { id = 1, finished = false }, { id = 2, finished = false } }, 1, {})
        expect(#r).toBe(2)
        expect(r[1].status).toBe('dnf')
    end)
end)

describe('buildSequence', function()
    local route = { start = { x = 0, y = 0, z = 0 }, checkpoints = { { x = 100, y = 0, z = 0 }, { x = 100, y = 100, z = 0 } } }

    it('sprint ends on the last checkpoint', function()
        local seq = RaceLogic.buildSequence(route, 'sprint', 1)
        expect(#seq).toBe(2)
        expect(seq[1].kind).toBe('checkpoint')
        expect(seq[2].kind).toBe('finish')
        expect(seq[2].number).toBe(2)
    end)
    it('lap race passes back through the start each lap', function()
        local seq = RaceLogic.buildSequence(route, 'lap', 3)
        expect(#seq).toBe(9)
        expect(seq[3].kind).toBe('lap')
        expect(seq[3].number).toBe(0)
        expect(seq[6].kind).toBe('lap')
        expect(seq[9].kind).toBe('finish')
        expect(seq[9].lap).toBe(3)
    end)
    it('empty without start or checkpoints', function()
        expect(#RaceLogic.buildSequence({ checkpoints = {} }, 'sprint', 1)).toBe(0)
        expect(#RaceLogic.buildSequence({ checkpoints = route.checkpoints }, 'sprint', 1)).toBe(0)
    end)
    it('distance sums every segment', function()
        expect(RaceLogic.raceDistance(route, 'sprint', 1)).toBeCloseTo(200)
        expect(RaceLogic.raceDistance(route, 'lap', 2)).toBeCloseTo(2 * (200 + math.sqrt(2) * 100))
    end)
end)

describe('isRouteValid', function()
    it('requires a start and at least one checkpoint', function()
        expect(RaceLogic.isRouteValid({ checkpoints = { {} } })).toBeFalsy()
        expect(RaceLogic.isRouteValid({ start = {}, checkpoints = {} })).toBeFalsy()
        expect(RaceLogic.isRouteValid({ start = {}, checkpoints = { {} } })).toBeTruthy()
    end)
end)

describe('validatePlan', function()
    local base = function(over)
        local d = { scheduledAt = NOW + 3600000, type = 'sprint', pointsMinPlace = 3 }
        for k, v in pairs(over or {}) do d[k] = v end
        return d
    end

    it('accepts a minimal sprint', function()
        local plan = RaceLogic.validatePlan(base(), planCfg, NOW)
        expect(plan.type).toBe('sprint')
        expect(plan.laps).toBe(1)
        expect(plan.maxParticipants).toBeNil()
        expect(plan.cashprizeTotal).toBe(0)
    end)
    it('requires laps for lap races', function()
        local _, e = RaceLogic.validatePlan(base({ type = 'lap' }), planCfg, NOW)
        expect(e).toBe('laps_invalid')
        expect(RaceLogic.validatePlan(base({ type = 'lap', laps = '3' }), planCfg, NOW).laps).toBe(3)
    end)
    it('rejects past dates and bad types', function()
        expect(select(2, RaceLogic.validatePlan(base({ scheduledAt = NOW - 3600000 }), planCfg, NOW))).toBe('date_past')
        expect(select(2, RaceLogic.validatePlan(base({ type = 'drift' }), planCfg, NOW))).toBe('type_invalid')
    end)
    it('empty max participants means unlimited', function()
        expect(RaceLogic.validatePlan(base({ maxParticipants = '' }), planCfg, NOW).maxParticipants).toBeNil()
        expect(RaceLogic.validatePlan(base({ maxParticipants = 8 }), planCfg, NOW).maxParticipants).toBe(8)
    end)
    it('min place cannot exceed max participants', function()
        expect(select(2, RaceLogic.validatePlan(base({ maxParticipants = 2 }), planCfg, NOW))).toBe('min_place_invalid')
    end)
    it('sums and sorts cashprizes', function()
        local plan = RaceLogic.validatePlan(base({ cashprizes = {
            { position = 2, amount = 500 }, { position = 1, amount = 1000 },
        } }), planCfg, NOW)
        expect(plan.cashprizeTotal).toBe(1500)
        expect(plan.cashprizes[1].position).toBe(1)
    end)
    it('rejects duplicate or invalid cashprizes', function()
        local dup = { { position = 1, amount = 10 }, { position = 1, amount = 20 } }
        expect(select(2, RaceLogic.validatePlan(base({ cashprizes = dup }), planCfg, NOW))).toBe('cashprize_duplicate')
        expect(select(2, RaceLogic.validatePlan(base({ cashprizes = { { position = 1, amount = 0 } } }), planCfg, NOW)))
            .toBe('cashprize_amount_invalid')
        expect(select(2, RaceLogic.validatePlan(base({ maxParticipants = 4, cashprizes = { { position = 5, amount = 1 } } }), planCfg, NOW)))
            .toBe('cashprize_position_invalid')
    end)
end)

describe('validators', function()
    local pcfg = { pseudoMinLength = 3, pseudoMaxLength = 20 }
    local pinCfg = { pinMinLength = 4, pinMaxLength = 8 }

    it('pseudo is trimmed and checked', function()
        expect(RaceLogic.validatePseudo('  Ghost_01 ', pcfg)).toBe('Ghost_01')
        expect(select(2, RaceLogic.validatePseudo('ab', pcfg))).toBe('pseudo_length')
        expect(select(2, RaceLogic.validatePseudo('bad name!', pcfg))).toBe('pseudo_chars')
        expect(select(2, RaceLogic.validatePseudo(nil, pcfg))).toBe('pseudo_required')
    end)
    it('pin must be 4-8 digits', function()
        expect(RaceLogic.validatePin('1234', pinCfg)).toBe('1234')
        expect(RaceLogic.validatePin(98765, pinCfg)).toBe('98765')
        expect(RaceLogic.validatePin('12a4', pinCfg)).toBeNil()
        expect(RaceLogic.validatePin('123', pinCfg)).toBeNil()
    end)
    it('route names', function()
        expect(RaceLogic.validateName(' Port loop ', 40)).toBe('Port loop')
        expect(select(2, RaceLogic.validateName('', 40))).toBe('name_required')
        expect(select(2, RaceLogic.validateName(('x'):rep(41), 40))).toBe('name_length')
        expect(select(2, RaceLogic.validateName('<b>', 40))).toBe('name_chars')
    end)
    it('checkpoint selections are deduplicated and sorted descending', function()
        expect(RaceLogic.normalizeIndexes({ 1, 3, 3, 2 }, 3)).toEqual({ 3, 2, 1 })
        expect(select(2, RaceLogic.normalizeIndexes({ 4 }, 3))).toBe('checkpoint_not_found')
        expect(select(2, RaceLogic.normalizeIndexes({}, 3))).toBe('checkpoint_selection_empty')
    end)
    it('positions are sanitized', function()
        expect(RaceLogic.sanitizePosition({ x = 1.234, y = 2, z = 3, h = 370 })).toEqual({ x = 1.23, y = 2, z = 3, h = 10 })
        expect(RaceLogic.sanitizePosition({ x = 1, y = 2 })).toBeNil()
        expect(RaceLogic.sanitizePosition({ x = 99999, y = 2, z = 3 })).toBeNil()
    end)
end)

describe('livePositions', function()
    it('furthest first, then earliest', function()
        local p = RaceLogic.livePositions({
            { id = 1, seq = 3, lastPassAt = 500 },
            { id = 2, seq = 4, lastPassAt = 900 },
            { id = 3, seq = 3, lastPassAt = 400 },
        })
        expect(p[2]).toBe(1)
        expect(p[3]).toBe(2)
        expect(p[1]).toBe(3)
    end)
end)

describe('isBanned', function()
    it('handles permanent, temporary and expired bans', function()
        expect(RaceLogic.isBanned({ banned_permanent = 1 }, NOW)).toBeTruthy()
        expect(RaceLogic.isBanned({ banned_permanent = 0, banned_until = NOW + 1000 }, NOW)).toBeTruthy()
        expect(RaceLogic.isBanned({ banned_permanent = 0, banned_until = NOW - 1000 }, NOW)).toBeFalsy()
        expect(RaceLogic.isBanned({ banned_permanent = 0 }, NOW)).toBeFalsy()
    end)
end)
