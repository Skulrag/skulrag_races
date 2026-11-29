import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp, useRpc } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { formatDistance } from '../lib/format.js';
import { Badge, Button, ConfirmModal, ErrorState, Loader } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

const coord = (v) => (typeof v === 'number' ? v.toFixed(2) : '—');

export default function RouteDetailPage() {
  const { t } = useTranslation();
  const { mode, params, go, previewId, setPreview, locale } = useApp();
  const route = useRpc('route:get', { mode, id: params.id }, [mode, params.id]);
  const [run, busy] = useAction();
  const [selected, setSelected] = useState([]);
  const [moveNumber, setMoveNumber] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);

  const back = () => (mode === 'illegal' ? go('manage', { tab: 'routes' }) : go('routes'));

  if (route.error) return <ErrorState code={route.error} onRetry={route.reload} />;
  if (!route.data) return <Loader />;

  const r = route.data;
  const previewing = previewId === r.id;

  const mutate = async (name, extra = {}, success = 'route.saved') => {
    const res = await run(() => rpc(name, { mode, id: r.id, ...extra }), success);
    if (res.ok) route.setData(res.data);
    return res;
  };

  const togglePreview = async () => {
    setPreviewBusy(true);
    await setPreview(previewing ? null : { id: r.id, name: r.name, start: r.start, checkpoints: r.checkpoints });
    setPreviewBusy(false);
  };

  const toggle = (n) => setSelected((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n]));
  const allSelected = r.checkpoints.length > 0 && selected.length === r.checkpoints.length;

  const move = async () => {
    const n = parseInt(String(moveNumber).replace('#', ''), 10);
    if (!n || n < 1 || n > r.checkpoints.length) {
      await run(() => Promise.reject({ code: 'checkpoint_number' }));
      return;
    }
    const res = await mutate('route:moveCheckpoint', { number: n });
    if (res.ok) setMoveNumber('');
  };

  const deleteSelected = async () => {
    const res = await mutate('route:deleteCheckpoints', { numbers: selected });
    setConfirmDelete(false);
    if (res.ok) setSelected([]);
  };

  return (
    <div className="page">
      <button type="button" className="link-back" onClick={back}><Icon name="back" size={14} />{t('route.back')}</button>
      <header className="page-header">
        <div>
          <h1>{r.name} {r.validated ? <Badge>{t('routes.validated')}</Badge> : <Badge tone="neutral">{t('routes.draft')}</Badge>}</h1>
          <p className="muted">{t('common.checkpoints')} : {r.checkpoints.length} · {t('common.distance')} : {formatDistance(r.distance, locale)}</p>
        </div>
        <div className="page-actions">
          <Button variant={previewing ? 'secondary' : 'ghost'} icon={previewing ? 'eyeOff' : 'eye'} busy={previewBusy}
            disabled={!r.start} onClick={togglePreview}>
            {previewing ? t('route.preview_hide') : t('route.preview_show')}
          </Button>
          <Button icon="check" busy={busy} disabled={!r.isValid || r.validated}
            title={r.isValid ? '' : t('route.validate_hint')}
            onClick={() => mutate('route:validate', {}, 'route.validated_ok')}>{t('route.validate')}</Button>
        </div>
      </header>

      {!r.validated && (
        <div className="notice">
          <Icon name="warning" />
          <span>{r.isValid ? t('route.edited_warning') : t('route.validate_hint')}</span>
        </div>
      )}

      <section className="glass-card start-card">
        <div className="start-info">
          <span className="cp-number start">#0</span>
          <div>
            <strong>{t('route.start')}</strong>
            {r.start ? (
              <span className="muted mono small">X {coord(r.start.x)} · Y {coord(r.start.y)} · Z {coord(r.start.z)} · {t('route.heading')} {Math.round(r.start.h || 0)}°</span>
            ) : <span className="muted small">{t('route.start_none')}</span>}
          </div>
        </div>
        <Button variant="secondary" icon="pin" busy={busy} onClick={() => mutate('route:setStart')}>{t('route.set_start')}</Button>
      </section>

      <section className="section">
        <h2 className="section-title">{t('route.checkpoints')}</h2>
        <div className="toolbar">
          <Button icon="plus" busy={busy} disabled={!r.start} title={r.start ? '' : t('route.start_first')}
            onClick={() => mutate('route:addCheckpoint')}>{t('route.add_checkpoint')}</Button>
          <div className="inline-group">
            <input className="input narrow" value={moveNumber} placeholder={t('route.move_placeholder')}
              disabled={!r.checkpoints.length} onChange={(e) => setMoveNumber(e.target.value.replace(/[^\d#]/g, ''))} />
            <Button variant="secondary" icon="move" busy={busy} disabled={!moveNumber} onClick={move}>{t('route.move')}</Button>
          </div>
          <Button variant="danger-ghost" icon="trash" disabled={!selected.length || busy} onClick={() => setConfirmDelete(true)}>
            {t('route.delete_selected')}{selected.length ? ` (${selected.length})` : ''}
          </Button>
        </div>
        {!r.start && <p className="muted small">{t('route.start_first')}</p>}

        <div className="table-wrap glass-card">
          <table className="table selectable">
            <thead>
              <tr>
                <th className="check">
                  <input type="checkbox" checked={allSelected} disabled={!r.checkpoints.length} title={t('route.select_all')}
                    onChange={() => setSelected(allSelected ? [] : r.checkpoints.map((_, i) => i + 1))} />
                </th>
                <th>#</th>
                <th>X</th>
                <th>Y</th>
                <th>Z</th>
              </tr>
            </thead>
            <tbody>
              {r.checkpoints.length === 0 && <tr><td colSpan={5} className="muted center">{t('route.empty')}</td></tr>}
              {r.checkpoints.map((c, i) => {
                const n = i + 1;
                return (
                  <tr key={n} className={selected.includes(n) ? 'selected' : ''} onClick={() => toggle(n)}>
                    <td className="check"><input type="checkbox" checked={selected.includes(n)} onChange={() => toggle(n)} onClick={(e) => e.stopPropagation()} /></td>
                    <td><span className="cp-number">#{n}</span></td>
                    <td className="mono">{coord(c.x)}</td>
                    <td className="mono">{coord(c.y)}</td>
                    <td className="mono">{coord(c.z)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {confirmDelete && (
        <ConfirmModal title={t('route.delete_selected')} message={t('route.delete_confirm', { count: selected.length })}
          danger busy={busy} onConfirm={deleteSelected} onClose={() => setConfirmDelete(false)} />
      )}
    </div>
  );
}
