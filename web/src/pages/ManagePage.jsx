import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatMoney } from '../lib/format.js';
import { Badge, Button, Empty, ErrorState, Field, Loader, PageHeader, StatCard } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { RoutesList } from './RoutesPage.jsx';

const TABS = [
  { id: 'stats', icon: 'chart' },
  { id: 'routes', icon: 'route' },
  { id: 'moderation', icon: 'shield' },
];

function StatsTab() {
  const { t } = useTranslation();
  const { locale, refreshKey } = useApp();
  const [board, setBoard] = useState('points');
  const stats = useRpc('manage:stats', { board }, [board, refreshKey]);

  if (stats.error) return <ErrorState code={stats.error} onRetry={stats.reload} />;
  if (!stats.data) return <Loader />;
  const s = stats.data;

  return (
    <>
      <div className="stats-row">
        <StatCard icon="flag" label={t('manage.races')} value={s.races} />
        <StatCard icon="check" label={t('manage.finished')} value={s.finishedRaces} />
        <StatCard icon="calendar" label={t('manage.upcoming')} value={s.upcomingRaces} />
        <StatCard icon="route" label={t('manage.usable_routes')} value={s.usableRoutes} />
      </div>
      <section className="section">
        <div className="segmented wide">
          <button type="button" className={board === 'points' ? 'active' : ''} onClick={() => setBoard('points')}>
            <Icon name="star" size={15} />{t('manage.top_points')}
          </button>
          <button type="button" className={board === 'earnings' ? 'active' : ''} onClick={() => setBoard('earnings')}>
            <Icon name="money" size={15} />{t('manage.top_earnings')}
          </button>
        </div>
        {s.top.length === 0 ? <Empty icon="trophy">{t('manage.top_empty')}</Empty> : (
          <div className="podium-list">
            {s.top.map((p) => (
              <div key={p.pseudo} className={`podium-item glass-card p${p.rank}`}>
                <span className="rank big">{p.rank}</span>
                <strong>{p.pseudo}</strong>
                <span className="podium-value">{s.board === 'earnings' ? formatMoney(p.value, locale) : `${p.value} pts`}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function PinForm() {
  const { t } = useTranslation();
  const { session } = useApp();
  const [pin, setPin] = useState('');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => rpc('manage:setPin', { pin }), 'manage.pin_saved');
    if (res.ok) setPin('');
  };
  return (
    <form className="glass-card pin-admin" onSubmit={submit}>
      <div>
        <h3><Icon name="lock" size={16} /> {t('manage.pin_title')}</h3>
        <p className="muted small">{t('manage.pin_text')}</p>
      </div>
      <div className="inline-group">
        <Field label={t('manage.pin_new')}>
          <input className="input" type="password" inputMode="numeric" autoComplete="off" value={pin}
            minLength={session.limits.pinMin} maxLength={session.limits.pinMax} required
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Button type="submit" icon="check" busy={busy}>{t('app.save')}</Button>
      </div>
    </form>
  );
}

function ModerationTab() {
  const { t } = useTranslation();
  const { go, locale } = useApp();
  const players = useRpc('manage:players', {});

  return (
    <>
      <PinForm />
      <section className="section">
        <h2 className="section-title">{t('manage.players')}</h2>
        {players.error && <ErrorState code={players.error} onRetry={players.reload} />}
        {!players.error && !players.data && <Loader />}
        {players.data && (players.data.length === 0 ? <Empty icon="users">{t('manage.players_empty')}</Empty> : (
          <div className="table-wrap glass-card">
            <table className="table clickable">
              <thead>
                <tr>
                  <th>{t('common.pseudo')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('common.points')}</th>
                  <th>{t('common.races')}</th>
                  <th>{t('manage.registered_on')}</th>
                </tr>
              </thead>
              <tbody>
                {players.data.map((p) => (
                  <tr key={p.id} onClick={() => go('player', { id: p.id })}>
                    <td><strong>{p.pseudo}</strong></td>
                    <td>{p.ban.banned ? <Badge tone="danger">{t('manage.banned')}</Badge> : <Badge>{t('manage.allowed')}</Badge>}</td>
                    <td>{p.points}</td>
                    <td>{p.races}</td>
                    <td>{formatDate(p.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </>
  );
}

export default function ManagePage() {
  const { t } = useTranslation();
  const { params, go } = useApp();
  const tab = TABS.some((x) => x.id === params.tab) ? params.tab : 'stats';

  return (
    <div className="page">
      <PageHeader title={t('nav.manage')} />
      <div className="tabs">
        {TABS.map((x) => (
          <button key={x.id} type="button" className={`tab ${tab === x.id ? 'active' : ''}`} onClick={() => go('manage', { tab: x.id })}>
            <Icon name={x.icon} size={16} />{t(`manage.${x.id}`)}
          </button>
        ))}
      </div>
      {tab === 'stats' && <StatsTab />}
      {tab === 'routes' && <RoutesList embedded />}
      {tab === 'moderation' && <ModerationTab />}
    </div>
  );
}
