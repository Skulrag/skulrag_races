-- Tablet session: everything the UI needs when it opens.

RPC.register('session:get', function(ctx)
    return {
        now = Utils.now(),
        locale = Config.Locale,
        accentColor = Config.UI.accentColor,
        domain = Config.UI.domain,
        limits = {
            maxRoutes = Config.Routes.maxPerPlayer,
            routeNameMax = Config.Routes.nameMaxLength,
            maxCheckpoints = Config.Routes.maxCheckpoints,
            pseudoMin = Config.Profiles.pseudoMinLength,
            pseudoMax = Config.Profiles.pseudoMaxLength,
            pinMin = Config.GhostRaces.pinMinLength,
            pinMax = Config.GhostRaces.pinMaxLength,
            maxLaps = Config.Races.maxLaps,
            maxParticipants = Config.Races.maxParticipants,
            maxCashprizeLines = Config.Races.maxCashprizeLines,
            historyPageSize = Config.History.pageSize,
        },
        profile = Profiles.serialize(Profiles.get(ctx.identifier), false),
    }
end)
