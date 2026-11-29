import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDate, formatDistance } from '../lib/format.js';
import { Badge, Button, ConfirmModal, Empty, ErrorState, Loader, PageHeader, PromptModal } from '../components/ui.jsx';
import PlanRaceModal from '../components/PlanRaceModal.jsx';

/** Route list, used by the legal "Itinéraires" page and the illegal management "Itinéraire" tab. */
export function RoutesList({ embedded }) {
  const { t } = useTranslation();
  const { mode, go, session, locale } = useApp();
  const list = useRpc('routes:list', { mode }, [mode]);
  const [run, busy] = useAction();
  const [modal, setModal] = useState(null);
  const illegal = mode === 'illegal';

  if (list.error === 'no_profile') {
    return <Empty icon="user" action={<Button icon="user" onClick={() => go('profile')}>{t('races.go_profile')}</Button>}>{t('routes.need_profile')}</Empty>;
  }
  if (list.error) return <ErrorState code={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loader />;

  const { routes, limit } = list.data;
  const full = routes.length >= limit;
  const close = () => setModal(null);

  const create = async (name) => {
    const res = await run(() => rpc('route:create', { mode, name }));
    if (res.ok) { close(); go('route', { id: res.data.id }); }
  };
  const clone = async (name) => {
    const res = await run(() => rpc('route:clone', { mode, id: modal.route.id, name }));
    if (res.ok) { close(); go('route', { id: res.data.id }); }
  };
  const remove = async () => {
    const res = await run(() => rpc('route:delete', { mode, id: modal.route.id }), 'routes.deleted');
    if (res.ok) { close(); list.reload(); }
  };

  const header = (
    <PageHeader
      title={illegal ? t('routes.title_illegal') : t('routes.title')}
      subtitle={`${illegal ? t('routes.subtitle_illegal') : t('routes.subtitle')} · ${t('routes.count', { count: routes.length, limit })}`}
    >
      <Button icon="plus" disabled={full} onClick={() => setModal({ type: 'create' })}>{t('routes.create')}</Button>
    </PageHeader>
  );

  return (
    <div className={embedded ? '' : 'page'}>
      {header}
      {routes.length === 0 ? <Empty icon="route">{t('routes.empty')}</Empty> : (
        <div className="cards">
          {routes.map((r) => (
            <article key={r.id} className="card glass-card route-card">
              <header className="card-header">
                <div>
                  <h3>{r.name}</h3>
                  <span className="muted small">{formatDate(r.updatedAt, locale)}</span>
                </div>
                {r.validated ? <Badge>{t('routes.validated')}</Badge> : <Badge tone="neutral">{t('routes.draft')}</Badge>}
              </header>
              <div className="meta-grid">
                <span>{t('route.start')} : {r.hasStart ? '✓' : '✗'}</span>
                <span>{t('common.checkpoints')} : {r.checkpointCount}</span>
                <span>{t('common.distance')} : {formatDistance(r.distance, locale)}</span>
              </div>
              {!r.validated && <p className="muted small">{t('routes.not_validated_hint')}</p>}
              <footer className="card-actions">
                <Button icon="calendar" disabled={!r.validated} onClick={() => setModal({ type: 'plan', route: r })}>{t('routes.plan')}</Button>
                <Button variant="secondary" icon="edit" onClick={() => go('route', { id: r.id })}>{t('routes.edit')}</Button>
                <Button variant="ghost" icon="copy" disabled={full} onClick={() => setModal({ type: 'clone', route: r })}>{t('routes.clone')}</Button>
                <Button variant="danger-ghost" icon="trash" onClick={() => setModal({ type: 'delete', route: r })}>{t('routes.delete')}</Button>
              </footer>
            </article>
          ))}
        </div>
      )}

      {modal && modal.type === 'create' && (
        <PromptModal title={t('routes.create_title')} label={t('routes.name')} maxLength={session.limits.routeNameMax}
          confirmLabel={t('routes.create')} busy={busy} onSubmit={create} onClose={close} />
      )}
      {modal && modal.type === 'clone' && (
        <PromptModal title={t('routes.clone_title', { name: modal.route.name })} label={t('routes.clone_name')}
          initial={`${modal.route.name} (2)`.slice(0, session.limits.routeNameMax)} maxLength={session.limits.routeNameMax}
          confirmLabel={t('routes.clone')} busy={busy} onSubmit={clone} onClose={close} />
      )}
      {modal && modal.type === 'delete' && (
        <ConfirmModal title={t('routes.delete')} message={t('routes.delete_confirm', { name: modal.route.name })}
          danger busy={busy} onConfirm={remove} onClose={close} />
      )}
      {modal && modal.type === 'plan' && (
        <PlanRaceModal route={modal.route} onClose={close} onPlanned={() => { close(); go('races'); }} />
      )}
    </div>
  );
}

export default function RoutesPage() {
  return <RoutesList />;
}
