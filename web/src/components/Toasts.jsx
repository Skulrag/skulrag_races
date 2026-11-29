import Icon from './Icon.jsx';

const ICONS = { success: 'check', error: 'warning', info: 'flag' };

export default function Toasts({ toasts }) {
  return (
    <div className="toasts">
      {toasts.map((x) => (
        <div key={x.id} className={`toast toast-${x.type}`}>
          <Icon name={ICONS[x.type] || 'flag'} size={16} />
          <span>{x.message}</span>
        </div>
      ))}
    </div>
  );
}
