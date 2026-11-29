import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatMoney, formatTime } from '../lib/format.js';
import { Button, ErrorState, Field, Loader, PageHeader, StatCard } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { BanCard } from '../components/BannedNotice.jsx';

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
  const { mode, session } = useApp();
  const [pseudo, setPseudo] = useState('');
  const [run, busy] = useAction();
  const { pseudoMin, pseudoMax } = session.limits;

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => rpc('profile:create', { mode, pseudo }));
    if (res.ok) onCreated(res.data);
  };

  return (
    <div className="register glass-card">
      <span className="register-icon"><Icon name={mode === 'illegal' ? 'ghost' : 'user'} size={30} /></span>
      <h2>{t('profile.register_title')}</h2>
      <p className="muted">{mode === 'illegal' ? t('profile.register_text_illegal') : t('profile.register_text')}</p>
      <form className="form" onSubmit={submit}>
        <Field label={t('common.pseudo')} hint={t('profile.pseudo_hint', { min: pseudoMin, max: pseudoMax })}>
          <input className="input" value={pseudo} minLength={pseudoMin} maxLength={pseudoMax} required autoFocus
            onChange={(e) => setPseudo(e.target.value)} />
        </Field>
        <Button type="submit" icon="check" busy={busy}>{t('profile.register')}</Button>
      </form>
      <p className="muted small">{t('profile.separate')}</p>
    </div>
  );
}

export default function ProfilePage() {
  const { t } = useTranslation();
  const { mode, locale, setSession, toast } = useApp();
  const profile = useRpc('profile:get', { mode }, [mode]);

  if (profile.error) return <ErrorState code={profile.error} onRetry={profile.reload} />;
  if (profile.loading && !profile.data) return <Loader />;

  const onCreated = (p) => {
    profile.setData(p);
    if (mode === 'legal') setSession((s) => ({ ...s, legal: { ...s.legal, profile: p } }));
    toast('success', t('profile.created', { pseudo: p.pseudo }));
  };

  const p = profile.data;
  if (!p) return <div className="page"><RegisterForm onCreated={onCreated} /></div>;

  return (
    <div className="page">
      <PageHeader title={mode === 'illegal' ? t('profile.title_illegal') : t('profile.title')} />
      <div className="profile-hero glass-card">
        <span className="avatar">{p.pseudo.slice(0, 2).toUpperCase()}</span>
        <div>
          <h2>{p.pseudo}</h2>
          <span className="muted">{t('profile.member_since', { date: formatDate(p.createdAt, locale) })}</span>
        </div>
      </div>
      {p.ban && p.ban.banned && <BanCard ban={p.ban} />}
      <ProfileStats profile={p} />
    </div>
  );
}
