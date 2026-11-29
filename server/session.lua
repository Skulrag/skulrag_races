-- Tablet session: everything the UI needs when it opens.

RPC.register('session:get', function(ctx)
    local hasItem = Access.hasItem(ctx.src)
    local unlocked = hasItem and Access.isUnlocked(ctx.src)
    if not hasItem then Access.lock(ctx.src) end
    return {
        now = Utils.now(),
        locale = Config.Locale,
        accentColor = Config.UI.accentColor,
        domains = { legal = Config.UI.legalDomain, illegal = Config.UI.illegalDomain },
        limits = {
            maxRoutes = Config.Routes.maxPerPlayer,
            maxIllegalRoutes = Config.Routes.maxIllegal,
            routeNameMax = Config.Routes.nameMaxLength,
            maxCheckpoints = Config.Routes.maxCheckpoints,
            pseudoMin = Config.Profiles.pseudoMinLength,
            pseudoMax = Config.Profiles.pseudoMaxLength,
            pinMin = Config.Illegal.pinMinLength,
            pinMax = Config.Illegal.pinMaxLength,
            maxLaps = Config.Races.maxLaps,
            maxParticipants = Config.Races.maxParticipants,
            maxCashprizeLines = Config.Races.maxCashprizeLines,
            historyPageSize = Config.History.pageSize,
        },
        legal = { profile = Profiles.serialize(Profiles.get(ctx.identifier, 'legal'), false) },
        illegal = {
            access = hasItem,
            unlocked = unlocked,
            -- Manager status is only revealed once the section is unlocked.
            isManager = unlocked and Access.isManager(ctx.identifier) or false,
        },
    }
end)

RPC.register('illegal:unlock', function(ctx, data)
    Access.unlock(ctx.src, data.pin)
    return { isManager = Access.isManager(ctx.identifier) }
end)

RPC.register('illegal:lock', function(ctx)
    Access.lock(ctx.src)
    return true
end)
