import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatTime } from '../lib/format.js';
import Icon from './Icon.jsx';

function useElapsed(hud) {
  const [, force] = useState(0);
  const running = hud && hud.phase === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => force((n) => n + 1), 47);
    return () => clearInterval(id);
  }, [running]);
  if (!hud) return 0;
  return running ? (hud.elapsedMs || 0) + (Date.now() - hud.receivedAt) : hud.elapsedMs || 0;
}

function useGoFlash(hud) {
  const [show, setShow] = useState(false);
  const key = hud && hud.go ? hud.receivedAt : null;
  useEffect(() => {
    if (!key) return undefined;
    setShow(true);
    const id = setTimeout(() => setShow(false), 1500);
    return () => clearTimeout(id);
  }, [key]);
  return show;
}

export default function Hud({ hud }) {
  const { t } = useTranslation();
  const elapsed = useElapsed(hud);
  const go = useGoFlash(hud);
  if (!hud) return null;
  const ghost = hud.mode === 'illegal' ? 'theme-ghost' : 'theme-legal';

  if (hud.phase === 'countdown') {
    return <div className={`hud-center ${ghost}`}><span className="hud-countdown" key={hud.countdown}>{hud.countdown}</span></div>;
  }

  return (
    <>
      {go && <div className={`hud-center ${ghost}`}><span className="hud-countdown go">{t('hud.go')}</span></div>}
      <div className={`hud glass-panel ${ghost}`}>
        <div className="hud-title">
          <Icon name={hud.mode === 'illegal' ? 'ghost' : 'flag'} size={16} />
          <span>{hud.name}</span>
        </div>
        {hud.phase === 'staging' && (
          <div className="hud-staging">
            <strong>{t('hud.staging')}</strong>
            <span className="muted">{t('hud.staging_hint')}</span>
          </div>
        )}
        {hud.phase === 'running' && (
          <div className="hud-grid">
            <div><span className="hud-label">{t('hud.position')}</span><span className="hud-value">{hud.position || '-'}<small>/{hud.total || '-'}</small></span></div>
            {hud.type === 'lap' && <div><span className="hud-label">{t('hud.lap')}</span><span className="hud-value">{hud.lap}<small>/{hud.laps}</small></span></div>}
            <div><span className="hud-label">{t('hud.checkpoint')}</span><span className="hud-value">{hud.checkpoint}<small>/{hud.checkpoints}</small></span></div>
            <div className="wide"><span className="hud-label">{t('hud.time')}</span><span className="hud-value mono">{formatTime(elapsed)}</span></div>
            {hud.bestLap ? <div className="wide"><span className="hud-label">{t('hud.best_lap')}</span><span className="hud-value mono sm">{formatTime(hud.bestLap)}</span></div> : null}
          </div>
        )}
        {hud.phase === 'finished' && (
          <div className="hud-finished">
            <strong>{t('hud.finished')}</strong>
            <span className="hud-value">{hud.position ? `#${hud.position}` : '-'}</span>
            <span className="mono">{formatTime(hud.totalTime)}</span>
            {hud.bestLap ? <span className="muted">{t('hud.best_lap')} {formatTime(hud.bestLap)}</span> : null}
            <span className="muted">{t('hud.finished_wait')}</span>
          </div>
        )}
      </div>
    </>
  );
}
