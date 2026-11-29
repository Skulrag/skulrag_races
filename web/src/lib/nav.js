// Browser-like navigation (back / forward) kept in memory: the tablet is not a real browser.

export const LEGAL_PAGES = ['races', 'routes', 'history', 'profile'];
export const ILLEGAL_PAGES = ['races', 'history', 'manage', 'profile'];

export function createNav(entry) {
  return { stack: [entry], index: 0 };
}

export function navReducer(state, action) {
  switch (action.type) {
    case 'push': {
      const current = state.stack[state.index];
      if (sameEntry(current, action.entry)) return state;
      const stack = state.stack.slice(0, state.index + 1).concat(action.entry).slice(-50);
      return { stack, index: stack.length - 1 };
    }
    case 'replace': {
      const stack = state.stack.slice();
      stack[state.index] = action.entry;
      return { stack, index: state.index };
    }
    case 'back':
      return state.index > 0 ? { ...state, index: state.index - 1 } : state;
    case 'forward':
      return state.index < state.stack.length - 1 ? { ...state, index: state.index + 1 } : state;
    case 'reset':
      return createNav(action.entry);
    default:
      return state;
  }
}

export function sameEntry(a, b) {
  return a.mode === b.mode && a.page === b.page && JSON.stringify(a.params || {}) === JSON.stringify(b.params || {});
}

/** Fake URL shown in the address bar. */
export function entryUrl(entry, domains) {
  const domain = entry.mode === 'illegal' ? domains.illegal : domains.legal;
  const p = entry.params || {};
  let path = `/${entry.page}`;
  if (entry.page === 'route') path = `/routes/${p.id}`;
  else if (entry.page === 'race') path = `/history/${p.id}`;
  else if (entry.page === 'player') path = `/manage/players/${p.id}`;
  else if (entry.page === 'manage') path = `/manage/${p.tab || 'stats'}`;
  return `https://${domain}${path}`;
}

/** Which top level tab is highlighted for a page. */
export function navSection(entry) {
  if (entry.page === 'route') return entry.mode === 'illegal' ? 'manage' : 'routes';
  if (entry.page === 'race') return 'history';
  if (entry.page === 'player') return 'manage';
  return entry.page;
}
