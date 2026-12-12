import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useRpc } from '../lib/app.js';
import { formatDate, formatMoney } from '../lib/format.js';
import { Button, Empty, ErrorState, Loader, PageHeader, Pagination } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import PinModal from '../components/PinModal.jsx';

export default function HistoryPage() {
  const { t } = useTranslation();
  const { go, locale, refreshKey } = useApp();
  const [page, setPage] = useState(1);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [unlocking, setUnlocking] = useState(null);
  const list = useRpc('history:list', { page, search }, [page, search, refreshKey]);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  if (list.error === 'no_profile') {
    return <Empty icon="user" action={<Button icon="user" onClick={() => go('profile')}>{t('races.go_profile')}</Button>}>{t('races.need_profile')}</Empty>;
  }

  const data = list.data;
  return (
    <div className="page">
      <PageHeader title={t('history.title')} subtitle={data ? t('common.results', { count: data.total }) : ''}>
        <div className="search">
          <Icon name="search" size={16} />
          <input className="input" value={input} placeholder={t('history.search')} maxLength={64} onChange={(e) => setInput(e.target.value)} />
        </div>
      </PageHeader>

      {list.error && <ErrorState code={list.error} onRetry={list.reload} />}
      {!list.error && !data && <Loader />}
      {data && (data.items.length === 0 ? <Empty icon="history">{t('history.empty')}</Empty> : (
        <>
          <div className="table-wrap glass-card">
            <table className="table clickable">
              <thead>
                <tr>
                  <th>{t('common.date')}</th>
                  <th>{t('common.route')}</th>
                  <th>{t('common.type')}</th>
                  <th>{t('common.participants')}</th>
                  <th>{t('common.winner')}</th>
                  <th>{t('common.cashprize')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (r.locked ? (
                  <tr key={r.id} className="locked-row" title={t('ghost.history_locked')} onClick={() => setUnlocking(r.id)}>
                    <td colSpan={6}>
                      <span className="locked-row-blur" aria-hidden="true">██████████ · ████████████████ · ██████ · ██ · ████████</span>
                      <span className="locked-row-label"><Icon name="lock" size={14} />{t('ghost.locked_title')}</span>
                    </td>
                  </tr>
                ) : (
                  <tr key={r.id} onClick={() => go('race', { id: r.id })}>
                    <td>{formatDate(r.date, locale)}</td>
                    <td>
                      <strong>{r.routeName}</strong>
                      {r.ghost && <span className="ghost-mark" title={t('ghost.badge')}><Icon name="ghost" size={14} /></span>}
                    </td>
                    <td>{r.type === 'lap' ? `${t('common.lap')} · ${t('common.laps', { count: r.laps })}` : t('common.sprint')}</td>
                    <td>{r.participants}</td>
                    <td>{r.winner || t('common.none')}</td>
                    <td>{r.cashprizeTotal ? formatMoney(r.cashprizeTotal, locale) : t('common.none')}</td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      ))}

      {unlocking && (
        <PinModal raceId={unlocking} onClose={() => setUnlocking(null)}
          onUnlocked={() => { const id = unlocking; setUnlocking(null); go('race', { id }); }} />
      )}
    </div>
  );
}
