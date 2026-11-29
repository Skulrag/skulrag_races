import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { rpc } from '../lib/nui.js';
import { useApp } from '../lib/app.js';
import { Button, Modal } from './ui.jsx';
import Icon from './Icon.jsx';

export default function PinModal({ onClose, onUnlocked }) {
  const { t } = useTranslation();
  const { session } = useApp();
  const max = session ? session.limits.pinMax : 8;
  const [pin, setPin] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onUnlocked(await rpc('illegal:unlock', { pin }));
    } catch (err) {
      setError(err.code);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('ghost.pin_title')} onClose={onClose}>
      <form className="pin-form" onSubmit={submit}>
        <span className="pin-icon"><Icon name="lock" size={28} /></span>
        <p className="muted">{t('ghost.pin_text')}</p>
        <input className="input pin-input" type="password" inputMode="numeric" autoComplete="off" autoFocus
          value={pin} maxLength={max} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••" />
        <div className="pin-dots">
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
        </div>
        {error && <p className="form-error">{t(`errors.${error}`, { defaultValue: t('errors.internal') })}</p>}
        <Button type="submit" icon="lock" busy={busy} disabled={pin.length < 1}>{t('ghost.unlock')}</Button>
      </form>
    </Modal>
  );
}
