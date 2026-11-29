import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatMoney, formatTime, fromLocalInput, toLocalInput } from '../lib/format.js';
import { Badge, Button, ConfirmModal, ErrorState, Field, Loader } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { ProfileStats } from './ProfilePage.jsx';

export default function PlayerDetailPage() {
  const { t } = useTranslation();
  const { params, go, locale } = useApp();
  const player = useRpc('manage:player', { profileId: params.id }, [params.id]);
  const [run, busy] = useAction();
  const [until, setUntil] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(null);

  if (player.error) return <ErrorState code={player.error} onRetry={player.reload} />;
  if (!player.data) return <Loader />;
  const p = player.data;
  const ban = p.ban || {};

  const askBan = (e) => {
    e.preventDefault();
    const ms = fromLocalInput(until);
    setConfirm({
      type: 'ban',
      bannedUntil: ms,
      message: ms ? t('manage.ban_confirm_until', { pseudo: p.pseudo, date: formatDate(ms, locale) }) : t('manage.ban_confirm_perm', { pseudo: p.pseudo }),
    });
  };

  const apply = async () => {
    const res = confirm.type === 'ban'
      ? await run(() => rpc('manage:ban', { profileId: p.id, bannedUntil: confirm.bannedUntil, reason }), 'manage.banned_ok')
      : await run(() => rpc('manage:unban', { profileId: p.id }), 'manage.unbanned_ok');
    setConfirm(null);
    if (res.ok) {
      player.setData((d) => ({ ...d, ...res.data }));
      setUntil('');
      setReason('');
    }
  };

  return (
    <div className="page">
      <button type="button" className="link-back" onClick={() => go('manage', { tab: 'moderation' })}>
        <Icon name="back" size={14} />{t('manage.back')}
      </button>
      <div className="profile-hero glass-card">
        <span className="avatar">{p.pseudo.slice(0, 2).toUpperCase()}</span>
        <div>
          <h2>{t('manage.player_title', { pseudo: p.pseudo })}</h2>
          <span className="muted">{t('profile.member_since', { date: formatDate(p.createdAt, locale) })}</span>
        </div>
        <div className="hero-badge">
          {ban.banned ? (
            <Badge tone="danger">{ban.permanent ? t('manage.ban_status_perm') : t('manage.ban_status_until', { date: formatDate(ban.bannedUntil, locale) })}</Badge>
          ) : <Badge>{t('manage.allowed')}</Badge>}
        </div>
      </div>

      <ProfileStats profile={p} />

      <section className="section ban-section glass-card">
        {ban.banned ? (
          <div className="ban-current">
            <div>
              <h3><Icon name="shield" size={16} /> {ban.permanent ? t('manage.ban_status_perm') : t('manage.ban_status_until', { date: formatDate(ban.bannedUntil, locale) })}</h3>
              {ban.reason && <p className="muted">{t('ghost.reason', { reason: ban.reason })}</p>}
            </div>
            <Button icon="check" busy={busy} onClick={() => setConfirm({ type: 'unban', message: `${t('manage.unban')} ${p.pseudo} ?` })}>
              {t('manage.unban')}
            </Button>
          </div>
        ) : (
          <form className="form" onSubmit={askBan}>
            <h3><Icon name="shield" size={16} /> {t('manage.ban_title')}</h3>
            <div className="form-grid">
              <Field label={t('manage.ban_until')} hint={t('manage.ban_until_hint')}>
                <input type="datetime-local" className="input" value={until} min={toLocalInput(Date.now())} onChange={(e) => setUntil(e.target.value)} />
              </Field>
              <Field label={t('manage.ban_reason')}>
                <input className="input" value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            <div><Button type="submit" variant="danger" icon="shield" busy={busy}>{t('manage.ban')}</Button></div>
          </form>
        )}
      </section>

      <section className="section">
        <h2 className="section-title">{t('manage.recent')}</h2>
        {p.recent.length === 0 ? <p className="muted">{t('manage.recent_empty')}</p> : (
          <div className="table-wrap glass-card">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.route')}</th>
                  <th>{t('common.position')}</th>
                  <th>{t('common.time')}</th>
                  <th>{t('common.points')}</th>
                  <th>{t('common.prize')}</th>
                </tr>
              </thead>
              <tbody>
                {p.recent.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.date, locale)}</td>
                    <td>{r.routeName}</td>
                    <td>{r.position ? `#${r.position}` : <Badge tone="danger">{t('common.dnf')}</Badge>}</td>
                    <td className="mono">{formatTime(r.totalTime)}</td>
                    <td>{r.points || 0}</td>
                    <td>{r.prize ? formatMoney(r.prize, locale) : t('common.none')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirm && (
        <ConfirmModal title={p.pseudo} message={confirm.message} danger={confirm.type === 'ban'} busy={busy}
          onConfirm={apply} onClose={() => setConfirm(null)} />
      )}
    </div>
  );
}
