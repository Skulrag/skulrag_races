import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../lib/app.js';
import { entryUrl, navSection, PAGES } from '../lib/nav.js';
import Icon from './Icon.jsx';

const NAV_ICONS = { races: 'flag', routes: 'route', history: 'history', profile: 'user' };

function Clock() {
  const { locale, serverNow } = useApp();
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 10000);
    return () => clearInterval(id);
  }, [serverNow]);
  return <span>{new Date(now).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>;
}

export default function Tablet({ nav, onBack, onForward, onReload, onClose, children }) {
  const { t } = useTranslation();
  const { session, entry, go } = useApp();
  const domain = session ? session.domain : 'races.ls';
  const section = navSection(entry);
  const tabTitle = `LS Races · ${t(`nav.${section}`)}`;

  return (
    <div className="tablet-wrap">
      <div className="tablet">
        <span className="tablet-camera" />
        <div className="screen theme-legal">
          <div className="statusbar">
            <Clock />
            <span className="statusbar-right">
              <span>LS-Net 5G</span>
              <span className="battery" title={t('app.battery')}><span /></span>
            </span>
          </div>

          <div className="browser-tabs">
            <div className="browser-tab active">
              <Icon name="flag" size={14} />
              <span>{tabTitle}</span>
            </div>
            <button type="button" className="icon-btn close-btn" onClick={onClose} title={t('app.close')}>
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="browser-toolbar">
            <button type="button" className="icon-btn" disabled={nav.index === 0} onClick={onBack} title={t('app.back')}>
              <Icon name="back" />
            </button>
            <button type="button" className="icon-btn" disabled={nav.index >= nav.stack.length - 1} onClick={onForward}
              title={t('app.forward')}>
              <Icon name="forward" />
            </button>
            <button type="button" className="icon-btn" onClick={onReload} title={t('app.reload')}>
              <Icon name="reload" />
            </button>
            <div className="address-bar" title={t('app.secure')}>
              <Icon name="lock" size={14} />
              <span className="address">{entryUrl(entry, domain)}</span>
            </div>
          </div>

          <div className="site">
            <nav className="site-nav">
              <div className="brand">
                <span className="brand-logo"><Icon name="flag" size={18} /></span>
                <span>LS Races</span>
              </div>
              <div className="site-links">
                {PAGES.map((p) => (
                  <button key={p} type="button" className={`site-link ${section === p ? 'active' : ''}`} onClick={() => go(p)}>
                    <Icon name={NAV_ICONS[p]} size={16} />
                    <span>{t(`nav.${p}`)}</span>
                  </button>
                ))}
              </div>
            </nav>
            <main className="site-content">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
