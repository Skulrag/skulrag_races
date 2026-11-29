-- Minimal test harness: describe / it / expect.
Harness = { passed = 0, failed = 0, lines = {}, prefix = '' }

local function fmt(v)
    if type(v) == 'string' then return ('%q'):format(v) end
    return tostring(v)
end

local function deepEqual(a, b)
    if type(a) ~= type(b) then return false end
    if type(a) ~= 'table' then return a == b end
    for k, v in pairs(a) do if not deepEqual(v, b[k]) then return false end end
    for k in pairs(b) do if a[k] == nil then return false end end
    return true
end

function describe(name, fn)
    local previous = Harness.prefix
    Harness.prefix = previous .. name .. ' > '
    fn()
    Harness.prefix = previous
end

function it(name, fn)
    local ok, err = pcall(fn)
    if ok then
        Harness.passed = Harness.passed + 1
        Harness.lines[#Harness.lines + 1] = '\27[32m✓\27[0m ' .. Harness.prefix .. name
    else
        Harness.failed = Harness.failed + 1
        Harness.lines[#Harness.lines + 1] = '\27[31m✗\27[0m ' .. Harness.prefix .. name .. '\n      ' .. tostring(err)
    end
end

function expect(actual)
    return {
        toBe = function(expected)
            if actual ~= expected then error(('expected %s, got %s'):format(fmt(expected), fmt(actual)), 2) end
        end,
        toEqual = function(expected)
            if not deepEqual(actual, expected) then
                error(('tables differ: expected %s, got %s'):format(json and json.encode(expected) or '?', json and json.encode(actual) or '?'), 2)
            end
        end,
        toBeNil = function()
            if actual ~= nil then error(('expected nil, got %s'):format(fmt(actual)), 2) end
        end,
        toBeTruthy = function()
            if not actual then error(('expected truthy, got %s'):format(fmt(actual)), 2) end
        end,
        toBeFalsy = function()
            if actual then error(('expected falsy, got %s'):format(fmt(actual)), 2) end
        end,
        toBeCloseTo = function(expected, eps)
            if math.abs(actual - expected) > (eps or 0.01) then
                error(('expected ~%s, got %s'):format(fmt(expected), fmt(actual)), 2)
            end
        end,
        toContain = function(sub)
            if type(actual) ~= 'string' or not actual:find(sub, 1, true) then
                error(('expected %s to contain %s'):format(fmt(actual), fmt(sub)), 2)
            end
        end,
    }
end

--- Loads a resource file in the current state (globals are shared).
function loadResourceFile(path)
    local chunk, err = load(readFile(ROOT .. '/' .. path), '=' .. path)
    if not chunk then error(err) end
    return chunk()
end

function Harness.report()
    return { passed = Harness.passed, failed = Harness.failed, lines = Harness.lines }
end
