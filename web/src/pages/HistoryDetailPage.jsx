import { useTranslation } from 'react-i18next';
import { useApp, useRpc } from '../lib/app.js';
import { formatDate, formatMoney, formatTime } from '../lib/format.js';
import { Badge, ErrorState, Loader, StatCard } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

export default function HistoryDetailPage() {
  const { t } = useTranslation();
  const { params, go, locale } = useApp();
  const race = useRpc('history:get', { raceId: params.id }, [params.id]);

  if (race.error) return <ErrorState code={race.error} onRetry={race.reload} />;
  if (!race.data) return <Loader />;
  const r = race.data;

  return (
    <div className="page">
      <button type="button" className="link-back" onClick={() => go('history')}><Icon name="back" size={14} />{t('history.back')}</button>
      <header className="page-header">
        <div>
          <h1>{r.routeName} {r.ghost && <Badge tone="ghost"><Icon name="ghost" size={12} />{t('ghost.badge')}</Badge>}</h1>
          <p className="muted">{t('history.detail')} · {t('common.organizer')} : {r.organizerPseudo || t('common.organization')}</p>
        </div>
      </header>

      <div className="stats-row">
        <StatCard icon="calendar" label={t('common.date')} value={formatDate(r.date, locale)} />
        <StatCard icon="route" label={t('common.type')} value={r.type === 'lap' ? t('common.laps', { count: r.laps }) : t('common.sprint')} />
        <StatCard icon="users" label={t('common.participants')} value={r.scores.length} />
        <StatCard icon="money" label={t('common.cashprize')} value={formatMoney(r.cashprizeTotal, locale)} />
      </div>

      <section className="section">
        <h2 className="section-title">{t('history.scores')}</h2>
        <div className="table-wrap glass-card">
          <table className="table">
            <thead>
              <tr>
                <th>{t('common.position')}</th>
                <th>{t('common.pseudo')}</th>
                <th>{t('common.time')}</th>
                <th>{t('common.bestLap')}</th>
                <th>{t('common.points')}</th>
                <th>{t('common.prize')}</th>
              </tr>
            </thead>
            <tbody>
              {r.scores.map((s) => (
                <tr key={s.pseudo} className={s.position && s.position <= 3 ? `podium p${s.position}` : ''}>
                  <td>{s.position ? <span className="rank">{s.position}</span> : <Badge tone="danger">{t('common.dnf')}</Badge>}</td>
                  <td><strong>{s.pseudo}</strong></td>
                  <td className="mono">{formatTime(s.totalTime)}</td>
                  <td className="mono">{s.bestLap ? formatTime(s.bestLap) : t('common.none')}</td>
                  <td>{s.points}</td>
                  <td>{s.prize ? formatMoney(s.prize, locale) : t('common.none')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">{t('history.min_place')} : {r.pointsMinPlace}</p>
      </section>

      <section className="section">
        <h2 className="section-title">{t('history.cashprizes')}</h2>
        {r.cashprizes.length === 0 ? <p className="muted">{t('history.no_cashprize')}</p> : (
          <div className="chips">
            {r.cashprizes.map((c) => (
              <span key={c.position} className="chip"><strong>#{c.position}</strong> {formatMoney(c.amount, locale)}</span>
            ))}
            <span className="muted small">{t('history.manual')}</span>
          </div>
        )}
      </section>
    </div>
  );
}
