import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp, useRpc } from '../lib/app.js';
import { formatDate, formatMoney } from '../lib/format.js';
import { Button, Empty, ErrorState, Loader, PageHeader, Pagination } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import BannedNotice from '../components/BannedNotice.jsx';

export default function HistoryPage() {
  const { t } = useTranslation();
  const { mode, go, locale, refreshKey } = useApp();
  const [page, setPage] = useState(1);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const list = useRpc('history:list', { mode, page, search }, [mode, page, search, refreshKey]);

  useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  if (list.error === 'banned') return <BannedNotice />;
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
                {data.items.map((r) => (
                  <tr key={r.id} onClick={() => go('race', { id: r.id })}>
                    <td>{formatDate(r.date, locale)}</td>
                    <td><strong>{r.routeName}</strong></td>
                    <td>{r.type === 'lap' ? `${t('common.lap')} · ${t('common.laps', { count: r.laps })}` : t('common.sprint')}</td>
                    <td>{r.participants}</td>
                    <td>{r.winner || t('common.none')}</td>
                    <td>{r.cashprizeTotal ? formatMoney(r.cashprizeTotal, locale) : t('common.none')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      ))}
    </div>
  );
}
