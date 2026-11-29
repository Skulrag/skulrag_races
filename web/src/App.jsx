import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppContext } from './lib/app.js';
import { fetchNui, isBrowser, onRpcError, rpc } from './lib/nui.js';
import { applyAccent } from './lib/theme.js';
import { createNav, navReducer } from './lib/nav.js';
import Tablet from './components/Tablet.jsx';
import Hud from './components/Hud.jsx';
import Toasts from './components/Toasts.jsx';
import PinModal from './components/PinModal.jsx';
import { Loader, ErrorState } from './components/ui.jsx';
import RacesPage from './pages/RacesPage.jsx';
import RoutesPage from './pages/RoutesPage.jsx';
import RouteDetailPage from './pages/RouteDetailPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import HistoryDetailPage from './pages/HistoryDetailPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ManagePage from './pages/ManagePage.jsx';
import PlayerDetailPage from './pages/PlayerDetailPage.jsx';

const PAGES = {
  races: RacesPage,
  routes: RoutesPage,
  route: RouteDetailPage,
  history: HistoryPage,
  race: HistoryDetailPage,
  profile: ProfilePage,
  manage: ManagePage,
  player: PlayerDetailPage,
};

const HOME = { mode: 'legal', page: 'races', params: {} };
const KICK_CODES = ['locked', 'no_item'];

export default function App() {
  const { t, i18n } = useTranslation();
  const [visible, setVisible] = useState(isBrowser);
  const [session, setSession] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const [nav, dispatch] = useReducer(navReducer, HOME, createNav);
  const [pageKey, setPageKey] = useState(0);
  const [refresh, setRefresh] = useState({ legal: 0, illegal: 0 });
  const [toasts, setToasts] = useState([]);
  const [hud, setHud] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const [pinOpen, setPinOpen] = useState(false);
  const clockOffset = useRef(0);
  const entry = nav.stack[nav.index];
  const modeRef = useRef(entry.mode);
  modeRef.current = entry.mode;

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
      if (!s.illegal.unlocked && modeRef.current === 'illegal') dispatch({ type: 'reset', entry: HOME });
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
        setPinOpen(false);
      } else if (action === 'hud') {
        setHud(data && data.visible ? { ...data, receivedAt: Date.now() } : null);
      } else if (action === 'racesChanged') {
        setRefresh((r) => ({ ...r, [data]: (r[data] || 0) + 1 }));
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

  const go = useCallback((page, params = {}, mode) => {
    dispatch({ type: 'push', entry: { mode: mode || modeRef.current, page, params } });
  }, []);

  const replace = useCallback((page, params = {}) => {
    dispatch({ type: 'replace', entry: { mode: modeRef.current, page, params } });
  }, []);

  const leaveGhost = useCallback(async (silent) => {
    dispatch({ type: 'reset', entry: HOME });
    setSession((s) => (s ? { ...s, illegal: { ...s.illegal, unlocked: false, isManager: false } } : s));
    try { await rpc('illegal:lock'); } catch { /* already locked */ }
    if (!silent) toast('info', t('ghost.locked_out'));
  }, [toast, t]);

  useEffect(() => onRpcError((error) => {
    if (modeRef.current === 'illegal' && KICK_CODES.includes(error.code)) {
      dispatch({ type: 'reset', entry: HOME });
      setSession((s) => (s ? { ...s, illegal: { ...s.illegal, unlocked: false, isManager: false } } : s));
      loadSession();
    }
  }), [loadSession]);

  const enterGhost = useCallback(() => {
    if (session && session.illegal.unlocked) go('races', {}, 'illegal');
    else setPinOpen(true);
  }, [session, go]);

  const onUnlocked = useCallback((result) => {
    setPinOpen(false);
    setSession((s) => ({ ...s, illegal: { ...s.illegal, unlocked: true, isManager: !!result.isManager } }));
    toast('success', t('ghost.welcome'));
    dispatch({ type: 'push', entry: { mode: 'illegal', page: 'races', params: {} } });
  }, [toast, t]);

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
    mode: entry.mode,
    entry,
    params: entry.params || {},
    go,
    replace,
    toast,
    refreshKey: refresh[entry.mode] || 0,
    serverNow: () => Date.now() + clockOffset.current,
    previewId,
    setPreview,
    enterGhost,
    leaveGhost,
    reloadSession: loadSession,
    locale: i18n.language,
  }), [session, entry, go, replace, toast, refresh, previewId, setPreview, enterGhost, leaveGhost, loadSession, i18n.language]);

  const Page = PAGES[entry.page] || RacesPage;
  let content;
  if (sessionError) content = <ErrorState code={sessionError} onRetry={loadSession} />;
  else if (!session) content = <Loader />;
  else content = <Page key={`${entry.mode}:${entry.page}:${JSON.stringify(entry.params)}:${pageKey}`} />;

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
            {pinOpen && <PinModal onClose={() => setPinOpen(false)} onUnlocked={onUnlocked} />}
          </Tablet>
        )}
        <Toasts toasts={toasts} />
      </div>
    </AppContext.Provider>
  );
}
