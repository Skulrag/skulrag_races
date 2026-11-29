import { useTranslation } from 'react-i18next';
import { useApp, useRpc } from '../lib/app.js';
import { formatDate } from '../lib/format.js';
import Icon from './Icon.jsx';

/** Ban details of the player's ghost profile. */
export function BanCard({ ban }) {
  const { t } = useTranslation();
  const { locale } = useApp();
  return (
    <div className="state error banned">
      <Icon name="shield" size={40} />
      <h2>{t('ghost.banned_title')}</h2>
      <p>{ban.permanent || !ban.bannedUntil ? t('ghost.banned_permanent') : t('ghost.banned_until', { date: formatDate(ban.bannedUntil, locale) })}</p>
      {ban.reason && <p className="muted">{t('ghost.reason', { reason: ban.reason })}</p>}
    </div>
  );
}

/** Shown in the illegal section when an action fails with "banned": loads the ban details. */
export default function BannedNotice() {
  const profile = useRpc('profile:get', { mode: 'illegal' });
  return <BanCard ban={(profile.data && profile.data.ban) || {}} />;
}
