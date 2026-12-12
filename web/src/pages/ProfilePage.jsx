import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatMoney, formatTime } from '../lib/format.js';
import { Badge, Button, Empty, ErrorState, Field, Loader, PageHeader, Pagination, StatCard } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const STATUS_TONES = { scheduled: 'neutral', staging: 'warning', running: 'live', finished: 'accent', canceled: 'danger' };

export function ProfileStats({ profile }) {
  const { t } = useTranslation();
  const { locale } = useApp();
  const s = profile.stats || {};
  return (
    <div className="stats-grid">
      <StatCard icon="trophy" label={t('profile.wins')} value={s.wins || 0} />
      <StatCard icon="money" label={t('profile.earnings')} value={formatMoney(s.earnings, locale)} />
      <StatCard icon="star" label={t('profile.points')} value={s.points || 0} />
      <StatCard icon="flag" label={t('profile.races')} value={s.races || 0} />
      <StatCard icon="timer" label={t('profile.best_time')} value={s.bestTime ? formatTime(s.bestTime) : t('common.none')} />
      <StatCard icon="timer" label={t('profile.best_lap')} value={s.bestLap ? formatTime(s.bestLap) : t('common.none')} />
    </div>
  );
}

function RegisterForm({ onCreated }) {
  const { t } = useTranslation();
  const { session } = useApp();
  const [pseudo, setPseudo] = useState('');
  const [run, busy] = useAction();
  const { pseudoMin, pseudoMax } = session.limits;

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => rpc('profile:create', { pseudo }));
    if (res.ok) onCreated(res.data);
  };

  return (
    <div className="register glass-card">
      <span className="register-icon"><Icon name="user" size={30} /></span>
      <h2>{t('profile.register_title')}</h2>
      <p className="muted">{t('profile.register_text')}</p>
      <form className="form" onSubmit={submit}>
        <Field label={t('common.pseudo')} hint={t('profile.pseudo_hint', { min: pseudoMin, max: pseudoMax })}>
          <input className="input" value={pseudo} minLength={pseudoMin} maxLength={pseudoMax} required autoFocus
            onChange={(e) => setPseudo(e.target.value)} />
        </Field>
        <Button type="submit" icon="check" busy={busy}>{t('profile.register')}</Button>
      </form>
    </div>
  );
}

function OrganizedRaces() {
  const { t } = useTranslation();
  const { go, locale, refreshKey } = useApp();
  const [page, setPage] = useState(1);
  const list = useRpc('profile:organized', { page }, [page, refreshKey]);
  const data = list.data;

  return (
    <section className="section">
      <h2 className="section-title">{t('profile.organized_title')}</h2>
      {list.error && <ErrorState code={list.error} onRetry={list.reload} />}
      {!list.error && !data && <Loader />}
      {data && (data.items.length === 0 ? <Empty icon="calendar">{t('profile.organized_empty')}</Empty> : (
        <>
          <div className="table-wrap glass-card">
            <table className="table clickable">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.route')}</th>
                  <th>{t('common.type')}</th>
                  <th>{t('common.participants')}</th>
                  <th>{t('common.cashprize')}</th>
                  <th>{t('profile.status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => {
                  const finished = r.status === 'finished';
                  return (
                    <tr key={r.id} className={finished ? '' : 'static'}
                      onClick={() => (finished ? go('race', { id: r.id }) : r.status !== 'canceled' && go('races'))}>
                      <td>{formatDate(r.finishedAt || r.scheduledAt, locale)}</td>
                      <td>
                        <strong>{r.routeName}</strong>
                        {r.ghost && (
                          <span className="ghost-mark" title={t('ghost.badge')}>
                            <Icon name="ghost" size={14} />{r.pin && <code>{r.pin}</code>}
                          </span>
                        )}
                      </td>
                      <td>{r.type === 'lap' ? `${t('common.lap')} · ${t('common.laps', { count: r.laps })}` : t('common.sprint')}</td>
                      <td>{r.participants}</td>
                      <td>{r.cashprizeTotal ? formatMoney(r.cashprizeTotal, locale) : t('common.none')}</td>
                      <td><Badge tone={STATUS_TONES[r.status] || 'neutral'}>{t(`status.${r.status}`)}</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      ))}
    </section>
  );
}

export default function ProfilePage() {
  const { t } = useTranslation();
  const { locale, setSession, toast } = useApp();
  const profile = useRpc('profile:get', {});

  if (profile.error) return <ErrorState code={profile.error} onRetry={profile.reload} />;
  if (profile.loading && !profile.data) return <Loader />;

  const onCreated = (p) => {
    profile.setData(p);
    setSession((s) => ({ ...s, profile: p }));
    toast('success', t('profile.created', { pseudo: p.pseudo }));
  };

  const p = profile.data;
  if (!p) return <div className="page"><RegisterForm onCreated={onCreated} /></div>;

  return (
    <div className="page">
      <PageHeader title={t('profile.title')} />
      <div className="profile-hero glass-card">
        <span className="avatar">{p.pseudo.slice(0, 2).toUpperCase()}</span>
        <div>
          <h2>{p.pseudo}</h2>
          <span className="muted">{t('profile.member_since', { date: formatDate(p.createdAt, locale) })}</span>
        </div>
      </div>
      <ProfileStats profile={p} />
      <OrganizedRaces />
    </div>
  );
}
