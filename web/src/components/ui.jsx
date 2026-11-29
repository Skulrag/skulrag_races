import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon.jsx';

export function Button({ variant = 'primary', icon, children, busy, className = '', ...props }) {
  return (
    <button type="button" {...props} className={`btn btn-${variant} ${className}`} disabled={busy || props.disabled}>
      {busy ? <span className="spinner sm" /> : icon && <Icon name={icon} size={16} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Badge({ tone = 'accent', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Loader() {
  const { t } = useTranslation();
  return (
    <div className="state">
      <span className="spinner" />
      <span>{t('app.loading')}</span>
    </div>
  );
}

export function Empty({ icon = 'flag', children, action }) {
  return (
    <div className="state empty">
      <Icon name={icon} size={34} />
      <p>{children}</p>
      {action}
    </div>
  );
}

export function ErrorState({ code, onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="state error">
      <Icon name="warning" size={34} />
      <p>{t(`errors.${code}`, { defaultValue: t('errors.internal') })}</p>
      {onRetry && <Button variant="ghost" icon="reload" onClick={onRetry}>{t('app.retry')}</Button>}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function StatCard({ icon, label, value }) {
  return (
    <div className="stat glass-card">
      <span className="stat-icon"><Icon name={icon} size={20} /></span>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Pagination({ page, pages, onChange }) {
  const { t } = useTranslation();
  if (pages <= 1) return null;
  return (
    <div className="pagination">
      <Button variant="ghost" icon="back" disabled={page <= 1} onClick={() => onChange(page - 1)}>{t('common.previous')}</Button>
      <span className="muted">{t('common.page', { page, pages })}</span>
      <Button variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t('common.next')}
      </Button>
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal glass-panel ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="close"><Icon name="close" /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmModal({ title, message, confirmLabel, danger, busy, onConfirm, onClose }) {
  const { t } = useTranslation();
  return (
    <Modal title={title} onClose={onClose} footer={(
      <>
        <Button variant="ghost" onClick={onClose}>{t('app.cancel')}</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirmLabel || t('app.confirm')}</Button>
      </>
    )}>
      <p>{message}</p>
    </Modal>
  );
}

/** Single text input modal (route name, clone name…). */
export function PromptModal({ title, label, initial = '', maxLength, confirmLabel, busy, onSubmit, onClose }) {
  const { t } = useTranslation();
  return (
    <Modal title={title} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget).get('value')); }}>
        <Field label={label}>
          <input name="value" className="input" defaultValue={initial} maxLength={maxLength} autoFocus />
        </Field>
        <div className="modal-footer inline">
          <Button variant="ghost" onClick={onClose}>{t('app.cancel')}</Button>
          <Button type="submit" busy={busy}>{confirmLabel || t('app.confirm')}</Button>
        </div>
      </form>
    </Modal>
  );
}
