import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppContext } from './lib/app.js';
import { fetchNui, isBrowser, rpc } from './lib/nui.js';
import { applyAccent } from './lib/theme.js';
import { createNav, navReducer } from './lib/nav.js';
import Tablet from './components/Tablet.jsx';
import Hud from './components/Hud.jsx';
import Toasts from './components/Toasts.jsx';
import { Loader, ErrorState } from './components/ui.jsx';
import RacesPage from './pages/RacesPage.jsx';
import RoutesPage from './pages/RoutesPage.jsx';
import RouteDetailPage from './pages/RouteDetailPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import HistoryDetailPage from './pages/HistoryDetailPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

const PAGES = {
  races: RacesPage,
  routes: RoutesPage,
  route: RouteDetailPage,
  history: HistoryPage,
  race: HistoryDetailPage,
  profile: ProfilePage,
};

const HOME = { page: 'races', params: {} };

export default function App() {
  const { t, i18n } = useTranslation();
  const [visible, setVisible] = useState(isBrowser);
  const [session, setSession] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const [nav, dispatch] = useReducer(navReducer, HOME, createNav);
  const [pageKey, setPageKey] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [hud, setHud] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const clockOffset = useRef(0);
  const entry = nav.stack[nav.index];

  const toast = useCallback((type, message) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list.slice(-3), { id, type, message }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
  }, []);

  const loadSession = useCallback(async () => {
    setSessionError(null);
    try {
      const s = await rpc('session:get');
      clockOffset.current = s.now - Date.now();
      if (s.locale && i18n.language !== s.locale) i18n.changeLanguage(s.locale);
      applyAccent(s.accentColor);
      setSession(s);
      return s;
    } catch (e) {
      setSessionError(e.code);
      return null;
    }
  }, [i18n]);

  useEffect(() => {
    if (isBrowser) loadSession();
    const onMessage = (event) => {
      const { action, data } = event.data || {};
      if (action === 'open') {
        setVisible(true);
        setPreviewId(data && data.previewRouteId ? data.previewRouteId : null);
        loadSession();
      } else if (action === 'close') {
        setVisible(false);
      } else if (action === 'hud') {
        setHud(data && data.visible ? { ...data, receivedAt: Date.now() } : null);
      } else if (action === 'racesChanged') {
        setRefreshKey((n) => n + 1);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loadSession]);

  const close = useCallback(() => {
    if (isBrowser) return;
    fetchNui('close');
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, close]);

  const go = useCallback((page, params = {}) => {
    dispatch({ type: 'push', entry: { page, params } });
  }, []);

  const replace = useCallback((page, params = {}) => {
    dispatch({ type: 'replace', entry: { page, params } });
  }, []);

  const setPreview = useCallback(async (route) => {
    try {
      const res = await fetchNui('preview', { route });
      if (res && res.ok) {
        setPreviewId(res.data && res.data.activeId ? res.data.activeId : null);
        return true;
      }
      toast('error', t(`errors.${(res && res.error) || 'internal'}`));
    } catch {
      toast('error', t('errors.internal'));
    }
    return false;
  }, [toast, t]);

  const ctx = useMemo(() => ({
    session,
    setSession,
    entry,
    params: entry.params || {},
    go,
    replace,
    toast,
    refreshKey,
    serverNow: () => Date.now() + clockOffset.current,
    previewId,
    setPreview,
    reloadSession: loadSession,
    locale: i18n.language,
  }), [session, entry, go, replace, toast, refreshKey, previewId, setPreview, loadSession, i18n.language]);

  const Page = PAGES[entry.page] || RacesPage;
  let content;
  if (sessionError) content = <ErrorState code={sessionError} onRetry={loadSession} />;
  else if (!session) content = <Loader />;
  else content = <Page key={`${entry.page}:${JSON.stringify(entry.params)}:${pageKey}`} />;

  return (
    <AppContext.Provider value={ctx}>
      <div className={`root ${isBrowser ? 'is-browser' : ''}`}>
        <Hud hud={hud} />
        {visible && (
          <Tablet
            nav={nav}
            onBack={() => dispatch({ type: 'back' })}
            onForward={() => dispatch({ type: 'forward' })}
            onReload={() => { setPageKey((k) => k + 1); loadSession(); }}
            onClose={close}
          >
            {content}
          </Tablet>
        )}
        <Toasts toasts={toasts} />
      </div>
    </AppContext.Provider>
  );
}
