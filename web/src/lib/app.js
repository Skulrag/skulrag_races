import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { rpc } from './nui.js';

export const AppContext = createContext(null);

export function useApp() {
  return useContext(AppContext);
}

/**
 * Loads an RPC and keeps it in state. `deps` controls reloading; `refreshKey` from the app
 * (incremented on "racesChanged") can be added to deps for live lists.
 */
export function useRpc(name, data, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const payload = useRef(data);
  payload.current = data;

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    rpc(name, payload.current)
      .then((res) => alive && setState({ data: res, error: null, loading: false }))
      .catch((e) => alive && setState({ data: null, error: e.code, loading: false }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, tick, ...deps]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const setData = useCallback((updater) => setState((s) => ({
    ...s, data: typeof updater === 'function' ? updater(s.data) : updater,
  })), []);
  return { ...state, reload, setData };
}

/** Runs an action with a busy flag; shows the translated error (or the success message) as a toast. */
export function useAction() {
  const { toast } = useApp();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (fn, successKey, successVars) => {
    setBusy(true);
    try {
      const res = await fn();
      if (successKey) toast('success', t(successKey, successVars));
      return { ok: true, data: res };
    } catch (e) {
      toast('error', t(`errors.${e.code || 'internal'}`, { defaultValue: t('errors.internal') }));
      return { ok: false, error: e.code };
    } finally {
      setBusy(false);
    }
  }, [toast, t]);

  return [run, busy];
}
