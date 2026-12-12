import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import Icon from './Icon.jsx';
import { Button, Field, Modal } from './ui.jsx';

/** Asks the PIN of a ghost race; on success the server returns the full race. */
export default function PinModal({ raceId, onClose, onUnlocked }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [run, busy] = useAction();

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => rpc('race:unlock', { raceId, pin }), 'ghost.unlocked');
    if (res.ok) onUnlocked(res.data);
    else setPin('');
  };

  return (
    <Modal title={t('ghost.unlock_title')} onClose={onClose}>
      <form className="form pin-form" onSubmit={submit}>
        <div className="pin-icon"><Icon name="lock" size={30} /></div>
        <p className="muted">{t('ghost.unlock_text')}</p>
        <Field label={t('ghost.pin')}>
          <input className="input pin-input" type="password" inputMode="numeric" autoComplete="off" autoFocus
            maxLength={16} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <div className="modal-footer inline">
          <Button variant="ghost" onClick={onClose}>{t('app.cancel')}</Button>
          <Button type="submit" icon="check" busy={busy} disabled={!pin}>{t('ghost.unlock')}</Button>
        </div>
      </form>
    </Modal>
  );
}
