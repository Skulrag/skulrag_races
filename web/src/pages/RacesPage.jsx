import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatDistance, formatMoney } from '../lib/format.js';
import { Badge, Button, ConfirmModal, Empty, ErrorState, Loader, PageHeader } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import PinModal from '../components/PinModal.jsx';

function useTicker(ms) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

function RaceMeta({ race }) {
  const { t } = useTranslation();
  const { locale } = useApp();
  return (
    <div className="meta-grid">
      <span><Icon name="calendar" size={14} />{formatDate(race.scheduledAt, locale)}</span>
      <span><Icon name="route" size={14} />{race.type === 'lap' ? `${t('common.lap')} · ${t('common.laps', { count: race.laps })}` : t('common.sprint')}</span>
      <span><Icon name="users" size={14} />{race.participantsCount} / {race.maxParticipants || '∞'}</span>
      <span><Icon name="pin" size={14} />{race.checkpointCount} {t('common.checkpoints').toLowerCase()} · {formatDistance(race.distance, locale)}</span>
      <span><Icon name="star" size={14} />{t('races.points_until', { place: race.pointsMinPlace })}</span>
      <span className={race.cashprizeTotal ? 'cash' : ''}><Icon name="money" size={14} />{race.cashprizeTotal ? formatMoney(race.cashprizeTotal, locale) : t('common.none')}</span>
    </div>
  );
}

function RaceCard({ race, onAction, busy }) {
  const { t } = useTranslation();
  const { locale, serverNow } = useApp();
  const full = race.maxParticipants && race.participantsCount >= race.maxParticipants;
  const canStart = race.isOrganizer && serverNow() >= race.scheduledAt;

  return (
    <article className="card glass-card race-card">
      <header className="card-header">
        <div>
          <h3>{race.routeName}</h3>
          <span className="muted small">{t('common.organizer')} : {race.organizerPseudo || t('common.organization')}</span>
        </div>
        <div className="badges">
          {race.ghost && <Badge tone="ghost"><Icon name="ghost" size={12} />{t('ghost.badge')}</Badge>}
          {race.isOrganizer && <Badge tone="neutral">{t('races.you_organize')}</Badge>}
          {race.isRegistered && <Badge>{t('races.registered')}</Badge>}
          {full && !race.isRegistered && <Badge tone="danger">{t('races.full')}</Badge>}
        </div>
      </header>
      <RaceMeta race={race} />
      {race.isOrganizer && race.pin && (
        <div className="pin-reveal small"><Icon name="lock" size={14} />{t('ghost.your_pin')} : <code>{race.pin}</code></div>
      )}
      <div className="participants small">
        <span className="muted">{t('races.participants_list')} :</span>{' '}
        {race.participants.length ? race.participants.join(', ') : <em className="muted">{t('races.nobody')}</em>}
      </div>
      <footer className="card-actions">
        {race.isRegistered ? (
          <Button variant="ghost" icon="close" busy={busy} onClick={() => onAction('race:unregister', race, 'races.unregistered_ok')}>{t('races.unregister')}</Button>
        ) : (
          <Button icon="check" busy={busy} disabled={!!full} onClick={() => onAction('race:register', race, 'races.registered_ok')}>{t('races.register')}</Button>
        )}
        {race.isOrganizer && (
          <>
            <Button variant="secondary" icon="play" busy={busy} disabled={!canStart}
              title={canStart ? '' : t('races.start_wait', { date: formatDate(race.scheduledAt, locale) })}
              onClick={() => onAction('race:start', race, 'races.started_ok')}>{t('races.start')}</Button>
            <Button variant="danger-ghost" icon="trash" busy={busy} onClick={() => onAction('race:cancel', race, 'races.canceled_ok', 'races.cancel_confirm')}>{t('races.cancel')}</Button>
          </>
        )}
        {race.isOrganizer && !canStart && <span className="muted small">{t('races.start_wait', { date: formatDate(race.scheduledAt, locale) })}</span>}
      </footer>
    </article>
  );
}

function LockedRaceCard({ onUnlock }) {
  const { t } = useTranslation();
  return (
    <article className="card glass-card race-card locked-card">
      <div className="locked-content" aria-hidden="true">
        <header className="card-header">
          <div>
            <h3>████████████</h3>
            <span className="muted small">████████ : ██████</span>
          </div>
        </header>
        <div className="meta-grid">
          {[0, 1, 2, 3, 4, 5].map((i) => <span key={i}>██████████</span>)}
        </div>
      </div>
      <button type="button" className="locked-overlay" onClick={onUnlock}>
        <span className="locked-icon"><Icon name="lock" size={26} /></span>
        <strong>{t('ghost.locked_title')}</strong>
        <span className="small">{t('ghost.locked_hint')}</span>
      </button>
    </article>
  );
}

function ActiveRaceCard({ race, onAction, busy }) {
  const { t } = useTranslation();
  const staging = race.status === 'staging';
  return (
    <article className="card glass-card race-card active-race">
      <header className="card-header">
        <div>
          <h3>{race.routeName}</h3>
          <span className="muted small">{t('common.organizer')} : {race.organizerPseudo || t('common.organization')}</span>
        </div>
        <div className="badges">
          {race.ghost && <Badge tone="ghost"><Icon name="ghost" size={12} />{t('ghost.badge')}</Badge>}
          <Badge tone={staging ? 'warning' : 'live'}>{staging ? t('races.staging') : t('races.running')}</Badge>
        </div>
      </header>
      {staging && race.isOrganizer && <p className="muted small">{t('races.staging_hint')}</p>}
      {race.live && race.live.length ? (
        <table className="table compact">
          <thead><tr><th>#</th><th>{t('common.pseudo')}</th><th>{t('races.progress')}</th></tr></thead>
          <tbody>
            {race.live.map((p) => (
              <tr key={p.pseudo}>
                <td>{p.position}</td>
                <td>{p.pseudo} {p.finished && <Badge>{t('common.finished')}</Badge>}</td>
                <td><div className="progress"><span style={{ width: `${p.finished ? 100 : p.progress}%` }} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted small">{t('races.live_empty')}</p>}
      {race.isOrganizer && (
        <footer className="card-actions">
          {staging ? (
            <>
              <Button icon="play" busy={busy} onClick={() => onAction('race:go', race, 'races.go_ok')}>{t('races.go')}</Button>
              <Button variant="danger-ghost" icon="trash" busy={busy} onClick={() => onAction('race:cancel', race, 'races.canceled_ok', 'races.cancel_confirm')}>{t('races.cancel')}</Button>
            </>
          ) : (
            <Button variant="danger" icon="stop" busy={busy} onClick={() => onAction('race:end', race, 'races.ended_ok', 'races.end_confirm')}>{t('races.end')}</Button>
          )}
        </footer>
      )}
    </article>
  );
}

export default function RacesPage() {
  const { t } = useTranslation();
  const { refreshKey, session, go } = useApp();
  const list = useRpc('races:list', {}, [refreshKey]);
  const [run, busy] = useAction();
  const [confirm, setConfirm] = useState(null);
  const [unlocking, setUnlocking] = useState(null);
  useTicker(15000);

  const execute = async ({ name, race, success }) => {
    await run(() => rpc(name, { raceId: race.id }), success);
    setConfirm(null);
    list.reload();
  };

  const onAction = (name, race, success, confirmKey) => {
    if (confirmKey) setConfirm({ name, race, success, message: t(confirmKey) });
    else execute({ name, race, success });
  };

  if (list.error === 'no_profile') {
    return <Empty icon="user" action={<Button icon="user" onClick={() => go('profile')}>{t('races.go_profile')}</Button>}>{t('races.need_profile')}</Empty>;
  }
  if (list.error) return <ErrorState code={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loader />;

  const needProfile = !session.profile;
  const { races, active } = list.data;

  return (
    <div className="page">
      {active.length > 0 && (
        <section className="section">
          <h2 className="section-title"><span className="live-dot" />{t('races.active_title')}</h2>
          <div className="cards">
            {active.map((r) => <ActiveRaceCard key={r.id} race={r} onAction={onAction} busy={busy} />)}
          </div>
        </section>
      )}

      <PageHeader title={t('races.title')} subtitle={t('races.subtitle')} />
      {needProfile && (
        <div className="notice">
          <Icon name="user" />
          <span>{t('races.need_profile')}</span>
          <Button variant="secondary" onClick={() => go('profile')}>{t('races.go_profile')}</Button>
        </div>
      )}
      {races.length === 0 ? (
        <Empty icon="flag">{t('races.empty')}<br /><span className="small">{t('races.plan_hint')}</span></Empty>
      ) : (
        <div className="cards">
          {races.map((r) => (r.locked
            ? <LockedRaceCard key={r.id} onUnlock={() => setUnlocking(r.id)} />
            : <RaceCard key={r.id} race={r} onAction={onAction} busy={busy} />))}
        </div>
      )}

      {unlocking && (
        <PinModal
          raceId={unlocking}
          onClose={() => setUnlocking(null)}
          onUnlocked={(race) => {
            setUnlocking(null);
            list.setData((d) => ({ ...d, races: d.races.map((r) => (r.id === race.id ? race : r)) }));
          }}
        />
      )}

      {confirm && (
        <ConfirmModal
          title={confirm.race.routeName}
          message={confirm.message}
          danger
          busy={busy}
          onConfirm={() => execute(confirm)}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
