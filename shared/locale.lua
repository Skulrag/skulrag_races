Locales = Locales or {}

Locales.fr = {
    race_staging = 'La course "%s" démarre ! Rendez-vous au point de départ (GPS).',
    race_staging_organizer = 'Course "%s" ouverte. Lancez le départ depuis la tablette quand tout le monde est prêt.',
    race_go = 'GO !',
    race_countdown = 'Départ dans %s',
    race_finished_position = 'Arrivée ! Vous terminez %s en %s.',
    race_finished_all = 'La course "%s" est terminée.',
    race_ended_dnf = 'La course "%s" a été clôturée. Vous n\'avez pas terminé.',
    race_canceled = 'La course "%s" a été annulée.',
    race_reconnected = 'Reprise de la course "%s".',
    race_already_active = 'Vous participez déjà à une autre course.',
    preview_on = 'Aperçu du circuit "%s" affiché.',
    preview_off = 'Aperçu du circuit masqué.',
    start_label = '#0 Départ',
    finish_label = 'Arrivée',
    lap = 'Tour %s/%s',
    no_access = 'Accès refusé.',
    banned_from_race = 'Vous avez été retiré des courses fantômes.',
    must_be_in_vehicle = 'Vous devez être dans un véhicule.',
}

Locales.en = {
    race_staging = 'Race "%s" is starting! Head to the start line (GPS).',
    race_staging_organizer = 'Race "%s" is open. Launch the start from the tablet when everyone is ready.',
    race_go = 'GO!',
    race_countdown = 'Start in %s',
    race_finished_position = 'Finish! You end %s in %s.',
    race_finished_all = 'Race "%s" is over.',
    race_ended_dnf = 'Race "%s" was closed. You did not finish.',
    race_canceled = 'Race "%s" has been canceled.',
    race_reconnected = 'Resuming race "%s".',
    race_already_active = 'You are already taking part in another race.',
    preview_on = 'Route "%s" preview displayed.',
    preview_off = 'Route preview hidden.',
    start_label = '#0 Start',
    finish_label = 'Finish',
    lap = 'Lap %s/%s',
    no_access = 'Access denied.',
    banned_from_race = 'You have been removed from ghost races.',
    must_be_in_vehicle = 'You must be in a vehicle.',
}

function L(key, ...)
    local dict = Locales[Config.Locale] or Locales.en
    local str = dict[key] or Locales.en[key] or key
    if select('#', ...) > 0 then
        return str:format(...)
    end
    return str
end
