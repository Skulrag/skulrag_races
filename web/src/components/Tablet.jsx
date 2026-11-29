import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../lib/app.js';
import { entryUrl, navSection, LEGAL_PAGES, ILLEGAL_PAGES } from '../lib/nav.js';
import Icon from './Icon.jsx';

const NAV_ICONS = { races: 'flag', routes: 'route', history: 'history', manage: 'shield', profile: 'user' };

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
  const { session, entry, go, enterGhost, leaveGhost } = useApp();
  const illegal = entry.mode === 'illegal';
  const domains = session ? session.domains : { legal: 'races.ls', illegal: 'ghost-races.onion' };
  const pages = (illegal ? ILLEGAL_PAGES : LEGAL_PAGES)
    .filter((p) => p !== 'manage' || (session && session.illegal.isManager));
  const section = navSection(entry);
  const tabTitle = `${illegal ? 'Ghost Races' : 'LS Races'} · ${t(`nav.${section}`)}`;

  return (
    <div className="tablet-wrap">
      <div className="tablet">
        <span className="tablet-camera" />
        <div className={`screen ${illegal ? 'theme-ghost' : 'theme-legal'}`}>
          <div className="statusbar">
            <Clock />
            <span className="statusbar-right">
              <span>{illegal ? t('app.onion') : 'LS-Net 5G'}</span>
              <span className="battery" title={t('app.battery')}><span /></span>
            </span>
          </div>

          <div className="browser-tabs">
            <div className="browser-tab active">
              <Icon name={illegal ? 'ghost' : 'flag'} size={14} />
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
            <div className="address-bar" title={illegal ? t('app.onion') : t('app.secure')}>
              <Icon name={illegal ? 'ghost' : 'lock'} size={14} />
              <span className="address">{entryUrl(entry, domains)}</span>
            </div>
          </div>

          <div className="site">
            <nav className="site-nav">
              <div className="brand">
                <span className="brand-logo"><Icon name={illegal ? 'ghost' : 'flag'} size={18} /></span>
                <span>{illegal ? 'Ghost Races' : 'LS Races'}</span>
              </div>
              <div className="site-links">
                {pages.map((p) => (
                  <button key={p} type="button" className={`site-link ${section === p ? 'active' : ''}`}
                    onClick={() => go(p, p === 'manage' ? { tab: 'stats' } : {})}>
                    <Icon name={NAV_ICONS[p]} size={16} />
                    <span>{t(`nav.${p}`)}</span>
                  </button>
                ))}
              </div>
              {illegal ? (
                <button type="button" className="btn btn-ghost-outline" onClick={() => leaveGhost()}>
                  <Icon name="exit" size={16} /><span>{t('nav.exit')}</span>
                </button>
              ) : (session && session.illegal.access && (
                <button type="button" className="btn btn-dark" onClick={enterGhost}>
                  <Icon name="ghost" size={16} /><span>{t('nav.ghost')}</span>
                </button>
              ))}
            </nav>
            <main className="site-content">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
