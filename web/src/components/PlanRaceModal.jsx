import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAction, useApp } from '../lib/app.js';
import { rpc } from '../lib/nui.js';
import { cashprizeTotal, formatMoney, fromLocalInput, toLocalInput } from '../lib/format.js';
import { Button, Field, Modal } from './ui.jsx';
import Icon from './Icon.jsx';

const toInt = (v) => (v === '' || v === null || v === undefined ? null : parseInt(v, 10));

export default function PlanRaceModal({ route, onClose, onPlanned }) {
  const { t } = useTranslation();
  const { session, locale } = useApp();
  const limits = session.limits;
  const [run, busy] = useAction();
  const [form, setForm] = useState(() => ({
    date: toLocalInput(Date.now() + 30 * 60 * 1000),
    type: 'sprint',
    laps: 3,
    maxParticipants: '',
    pointsMinPlace: 3,
    cashprizes: [],
    ghost: false,
    pin: '',
  }));

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setLine = (index, key, value) => setForm((f) => ({
    ...f, cashprizes: f.cashprizes.map((l, i) => (i === index ? { ...l, [key]: value } : l)),
  }));
  const addLine = () => setForm((f) => {
    const used = f.cashprizes.map((l) => toInt(l.position) || 0);
    return { ...f, cashprizes: [...f.cashprizes, { position: String(Math.max(0, ...used) + 1), amount: '' }] };
  });
  const removeLine = (index) => setForm((f) => ({ ...f, cashprizes: f.cashprizes.filter((_, i) => i !== index) }));

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(() => rpc('race:plan', {
      routeId: route.id,
      scheduledAt: fromLocalInput(form.date),
      type: form.type,
      laps: form.type === 'lap' ? toInt(form.laps) : 1,
      maxParticipants: toInt(form.maxParticipants),
      pointsMinPlace: toInt(form.pointsMinPlace),
      cashprizes: form.cashprizes.map((l) => ({ position: toInt(l.position), amount: toInt(l.amount) })),
      ghost: form.ghost,
      pin: form.ghost ? form.pin : null,
    }), 'plan.success');
    if (res.ok) onPlanned(res.data);
  };

  return (
    <Modal title={t('plan.title')} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <p className="muted">{t('plan.route', { name: route.name })}</p>
        <div className="form-grid">
          <Field label={t('plan.date')}>
            <input type="datetime-local" className="input" required value={form.date} onChange={set('date')} />
          </Field>
          <Field label={t('plan.type')}>
            <div className="segmented">
              {['sprint', 'lap'].map((type) => (
                <button key={type} type="button" className={form.type === type ? 'active' : ''}
                  onClick={() => setForm((f) => ({ ...f, type }))}>{t(`common.${type}`)}</button>
              ))}
            </div>
          </Field>
          {form.type === 'lap' && (
            <Field label={t('plan.laps')}>
              <input type="number" className="input" min={1} max={limits.maxLaps} required value={form.laps} onChange={set('laps')} />
            </Field>
          )}
          <Field label={t('plan.maxParticipants')} hint={t('plan.maxParticipants_hint')}>
            <input type="number" className="input" min={1} max={limits.maxParticipants} value={form.maxParticipants}
              placeholder={t('common.unlimited')} onChange={set('maxParticipants')} />
          </Field>
          <Field label={t('plan.minPlace')} hint={t('plan.minPlace_hint')}>
            <input type="number" className="input" min={1} max={toInt(form.maxParticipants) || limits.maxParticipants} required
              value={form.pointsMinPlace} onChange={set('pointsMinPlace')} />
          </Field>
        </div>

        <div className={`ghost-option ${form.ghost ? 'on' : ''}`}>
          <label className="switch">
            <input type="checkbox" checked={form.ghost} onChange={(e) => setForm((f) => ({ ...f, ghost: e.target.checked }))} />
            <span className="switch-track"><span className="switch-thumb" /></span>
            <span className="switch-label">
              <Icon name="ghost" size={16} />
              <span>
                <strong>{t('plan.ghost')}</strong>
                <span className="field-hint">{t('plan.ghost_hint')}</span>
              </span>
            </span>
          </label>
          {form.ghost && (
            <Field label={t('plan.pin')} hint={t('plan.pin_hint', { min: limits.pinMin, max: limits.pinMax })}>
              <input className="input pin-input" inputMode="numeric" autoComplete="off" required
                minLength={limits.pinMin} maxLength={limits.pinMax} pattern={`\\d{${limits.pinMin},${limits.pinMax}}`}
                value={form.pin} onChange={(e) => setForm((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '') }))} />
            </Field>
          )}
        </div>

        <div className="cashprizes">
          <div className="cashprizes-header">
            <div>
              <span className="field-label">{t('plan.cashprizes')}</span>
              <span className="field-hint">{t('plan.cashprizes_hint')}</span>
            </div>
            <Button variant="secondary" icon="plus" onClick={addLine} disabled={form.cashprizes.length >= limits.maxCashprizeLines}>
              {t('plan.add_line')}
            </Button>
          </div>
          {form.cashprizes.map((line, i) => (
            <div className="cashprize-line" key={i}>
              <Field label={t('plan.position')}>
                <input type="number" className="input" min={1} required value={line.position} onChange={(e) => setLine(i, 'position', e.target.value)} />
              </Field>
              <Field label={t('plan.amount')}>
                <input type="number" className="input" min={1} required value={line.amount} onChange={(e) => setLine(i, 'amount', e.target.value)} />
              </Field>
              <Button variant="danger-ghost" icon="trash" onClick={() => removeLine(i)} title={t('plan.remove')} />
            </div>
          ))}
          {form.cashprizes.length > 0 && (
            <p className="cashprize-total">{t('plan.total', { amount: formatMoney(cashprizeTotal(form.cashprizes), locale) })}</p>
          )}
        </div>

        <div className="modal-footer inline">
          <Button variant="ghost" onClick={onClose}>{t('app.cancel')}</Button>
          <Button type="submit" icon="calendar" busy={busy}>{t('plan.submit')}</Button>
        </div>
      </form>
    </Modal>
  );
}
