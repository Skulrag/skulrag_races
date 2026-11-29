// In-memory backend used when the UI runs in a regular browser (npm run dev). Mirrors the server RPC contract.

const now = () => Date.now();
const H = 3600 * 1000;
const ME = 'me';

const db = {
  pin: '1234',
  unlocked: false,
  isManager: true,
  hasItem: true,
  profiles: [
    { id: 1, identifier: ME, mode: 'legal', pseudo: 'Skul', createdAt: now() - 30 * 24 * H },
    { id: 2, identifier: 'a', mode: 'legal', pseudo: 'Nova', createdAt: now() - 20 * 24 * H },
    { id: 3, identifier: 'b', mode: 'illegal', pseudo: 'Shadow', createdAt: now() - 10 * 24 * H },
    { id: 4, identifier: 'c', mode: 'illegal', pseudo: 'Viper', createdAt: now() - 9 * 24 * H, bannedUntil: now() + 48 * H, reason: 'Triche' },
    { id: 5, identifier: 'd', mode: 'illegal', pseudo: 'Ghost', createdAt: now() - 8 * 24 * H },
  ],
  routes: [
    route(1, 'legal', ME, 'Vinewood Loop', 6, true),
    route(2, 'legal', ME, 'Port de Los Santos', 3, false),
    route(3, 'illegal', 'b', 'Tunnel Run', 5, true),
  ],
  races: [],
  nextId: 100,
};

function route(id, mode, owner, name, count, validated) {
  const start = { x: 120.5, y: -560.2, z: 30.1, h: 90 };
  const checkpoints = Array.from({ length: count }, (_, i) => ({ x: 120.5 + (i + 1) * 180, y: -560.2 + (i % 2) * 120, z: 30 }));
  return { id, mode, owner, name, validated, start, checkpoints, updatedAt: now() - id * H };
}

function seedRaces() {
  const r1 = db.routes[0];
  db.races.push(
    race({ id: 10, mode: 'legal', route: r1, organizer: 'a', organizerPseudo: 'Nova', scheduledAt: now() + 2 * H, type: 'lap', laps: 3, maxParticipants: 8, pointsMinPlace: 3, cashprizes: [{ position: 1, amount: 5000 }, { position: 2, amount: 2500 }], entries: ['Nova'] }),
    race({ id: 11, mode: 'legal', route: r1, organizer: ME, organizerPseudo: 'Skul', scheduledAt: now() - 60000, type: 'sprint', laps: 1, maxParticipants: null, pointsMinPlace: 5, cashprizes: [], entries: ['Skul', 'Nova'] }),
    race({ id: 12, mode: 'illegal', route: db.routes[2], organizer: 'b', organizerPseudo: null, scheduledAt: now() + 5 * H, type: 'sprint', laps: 1, maxParticipants: 6, pointsMinPlace: 3, cashprizes: [{ position: 1, amount: 25000 }], entries: ['Shadow'] }),
  );
  for (let i = 0; i < 23; i++) {
    const mode = i % 3 === 0 ? 'illegal' : 'legal';
    const pseudos = mode === 'legal' ? ['Skul', 'Nova', 'Blaze', 'Rex'] : ['Shadow', 'Ghost', 'Viper'];
    const n = pseudos.length;
    db.races.push(race({
      id: 200 + i, mode, route: mode === 'legal' ? r1 : db.routes[2], organizer: 'a', organizerPseudo: mode === 'legal' ? 'Nova' : null,
      scheduledAt: now() - (i + 1) * 24 * H, type: i % 2 ? 'lap' : 'sprint', laps: i % 2 ? 2 : 1, maxParticipants: null,
      pointsMinPlace: 2, cashprizes: i % 4 === 0 ? [{ position: 1, amount: 10000 }] : [], status: 'finished',
      finishedAt: now() - (i + 1) * 24 * H + H,
      results: pseudos.map((p, idx) => {
        const dnf = idx === n - 1 && i % 2 === 0;
        const position = dnf ? null : idx + 1;
        return {
          pseudo: p, status: dnf ? 'dnf' : 'finished', position, totalTime: dnf ? 0 : 180000 + idx * 4321 + i * 100,
          bestLap: dnf ? null : 85000 + idx * 1000, points: position && position <= 2 ? n - position + 1 : 0,
          prize: position === 1 && i % 4 === 0 ? 10000 : 0,
        };
      }),
    }));
  }
}

function race(r) {
  return { status: 'scheduled', live: [], ...r, entries: r.entries || (r.results || []).map((x) => x.pseudo) };
}
seedRaces();

class Fail extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = (code) => { throw new Fail(code); };

const profileOf = (mode) => db.profiles.find((p) => p.identifier === ME && p.mode === mode);
const isBanned = (p) => !!p && (p.permanent || (p.bannedUntil && p.bannedUntil > now()));
const banInfo = (p) => (isBanned(p)
  ? { banned: true, permanent: !!p.permanent, bannedUntil: p.permanent ? null : p.bannedUntil, reason: p.reason || null }
  : { banned: false, permanent: false });

function requireMode(mode) {
  if (mode !== 'legal' && mode !== 'illegal') fail('invalid_mode');
  if (mode === 'illegal') {
    if (!db.hasItem) fail('no_item');
    if (!db.unlocked) fail('locked');
  }
}
function requireManager() {
  requireMode('illegal');
  if (!db.isManager) fail('not_manager');
}
function requireProfile(mode, allowBanned) {
  const p = profileOf(mode);
  if (!p) fail('no_profile');
  if (!allowBanned && mode === 'illegal' && isBanned(p)) fail('banned');
  return p;
}

function stats(pseudo, mode) {
  const s = { races: 0, wins: 0, finished: 0, earnings: 0, points: 0, bestTime: null, bestLap: null };
  for (const r of db.races) {
    if (r.mode !== mode || r.status !== 'finished') continue;
    const e = r.results.find((x) => x.pseudo === pseudo);
    if (!e) continue;
    s.races++;
    if (e.position === 1) s.wins++;
    if (e.status === 'finished') {
      s.finished++;
      if (!s.bestTime || e.totalTime < s.bestTime) s.bestTime = e.totalTime;
      if (e.bestLap && (!s.bestLap || e.bestLap < s.bestLap)) s.bestLap = e.bestLap;
    }
    s.earnings += e.prize;
    s.points += e.points;
  }
  return s;
}

function serializeProfile(p, withStats) {
  if (!p) return null;
  const out = { id: p.id, pseudo: p.pseudo, mode: p.mode, createdAt: p.createdAt };
  if (withStats) out.stats = stats(p.pseudo, p.mode);
  if (p.mode === 'illegal') out.ban = banInfo(p);
  return out;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function routeDistance(r) {
  if (!r.start || !r.checkpoints.length) return 0;
  let d = 0;
  let prev = r.start;
  for (const c of r.checkpoints) { d += dist(prev, c); prev = c; }
  return Math.floor(d);
}

function serializeRoute(r, full) {
  const out = {
    id: r.id, name: r.name, validated: r.validated, hasStart: !!r.start, checkpointCount: r.checkpoints.length,
    isValid: !!r.start && r.checkpoints.length > 0, distance: routeDistance(r), updatedAt: r.updatedAt,
  };
  if (full) { out.start = r.start; out.checkpoints = r.checkpoints; }
  return out;
}

function canAccessRoutes(mode) {
  requireMode(mode);
  if (mode === 'illegal') requireManager();
  else requireProfile('legal');
}

function loadOwned(mode, id) {
  canAccessRoutes(mode);
  const r = db.routes.find((x) => x.id === id && x.mode === mode && (mode === 'illegal' || x.owner === ME));
  if (!r) fail('route_not_found');
  return r;
}

function validateName(name) {
  const n = (name || '').trim();
  if (!n) fail('name_required');
  if (n.length > 40) fail('name_length');
  return n;
}

const randomPos = () => ({ x: 200 + Math.random() * 800, y: -800 + Math.random() * 800, z: 30, h: Math.round(Math.random() * 360) });

function saveGeometry(r) {
  r.validated = false;
  r.updatedAt = now();
  return serializeRoute(r, true);
}

function routeLimit(mode) { return mode === 'illegal' ? 50 : 10; }
function countRoutes(mode) { return db.routes.filter((r) => r.mode === mode && (mode === 'illegal' || r.owner === ME)).length; }

function serializeRace(r, manager) {
  const organizer = r.organizer === ME || manager;
  const totalCash = r.cashprizes.reduce((s, c) => s + c.amount, 0);
  const myPseudo = profileOf(r.mode) && profileOf(r.mode).pseudo;
  return {
    id: r.id, mode: r.mode, status: r.status, routeName: r.route.name, organizerPseudo: r.organizerPseudo, isOrganizer: organizer,
    scheduledAt: r.scheduledAt, type: r.type, laps: r.laps, maxParticipants: r.maxParticipants, participantsCount: r.entries.length,
    participants: r.entries, pointsMinPlace: r.pointsMinPlace, cashprizeTotal: totalCash, checkpointCount: r.route.checkpoints.length,
    distance: routeDistance(r.route) * (r.type === 'lap' ? r.laps : 1), isRegistered: !!myPseudo && r.entries.includes(myPseudo),
    canStart: organizer && r.status === 'scheduled' && now() >= r.scheduledAt,
  };
}

function loadRaceFor(mode, raceId) {
  const r = db.races.find((x) => x.id === raceId && x.mode === mode);
  if (!r) fail('race_not_found');
  return r;
}
function organizedRace({ mode, raceId }) {
  requireMode(mode);
  const r = loadRaceFor(mode, raceId);
  if (r.organizer !== ME && !(mode === 'illegal' && db.isManager)) fail('not_organizer');
  return r;
}

function historyAccess(mode) {
  requireMode(mode);
  if (mode === 'illegal' && !db.isManager) requireProfile('illegal');
}

const handlers = {
  'session:get': () => ({
    now: now(), locale: 'fr', accentColor: '#22c55e',
    domains: { legal: 'races.ls', illegal: 'ghost-races.onion' },
    limits: { maxRoutes: 10, maxIllegalRoutes: 50, routeNameMax: 40, maxCheckpoints: 100, pseudoMin: 3, pseudoMax: 20, pinMin: 4, pinMax: 8, maxLaps: 50, maxParticipants: 64, maxCashprizeLines: 20, historyPageSize: 10 },
    legal: { profile: serializeProfile(profileOf('legal'), false) },
    illegal: { access: db.hasItem, unlocked: db.hasItem && db.unlocked, isManager: db.unlocked && db.isManager },
  }),
  'illegal:unlock': ({ pin }) => {
    if (!db.hasItem) fail('no_item');
    if (!/^\d{4,8}$/.test(pin || '')) fail('pin_invalid');
    if (pin !== db.pin) fail('pin_wrong');
    db.unlocked = true;
    return { isManager: db.isManager };
  },
  'illegal:lock': () => { db.unlocked = false; return true; },

  'profile:get': ({ mode }) => { requireMode(mode); return serializeProfile(profileOf(mode), true); },
  'profile:create': ({ mode, pseudo }) => {
    requireMode(mode);
    const p = (pseudo || '').trim();
    if (!p) fail('pseudo_required');
    if (p.length < 3 || p.length > 20) fail('pseudo_length');
    if (!/^[\w\-. ]+$/.test(p)) fail('pseudo_chars');
    if (profileOf(mode)) fail('profile_exists');
    if (db.profiles.some((x) => x.mode === mode && x.pseudo.toLowerCase() === p.toLowerCase())) fail('pseudo_taken');
    const profile = { id: db.nextId++, identifier: ME, mode, pseudo: p, createdAt: now() };
    db.profiles.push(profile);
    return serializeProfile(profile, true);
  },

  'routes:list': ({ mode }) => {
    canAccessRoutes(mode);
    const list = db.routes.filter((r) => r.mode === mode && (mode === 'illegal' || r.owner === ME))
      .sort((a, b) => b.updatedAt - a.updatedAt).map((r) => serializeRoute(r, false));
    return { routes: list, limit: routeLimit(mode) };
  },
  'route:get': ({ mode, id }) => serializeRoute(loadOwned(mode, id), true),
  'route:create': ({ mode, name }) => {
    canAccessRoutes(mode);
    const n = validateName(name);
    if (countRoutes(mode) >= routeLimit(mode)) fail('route_limit');
    const r = { id: db.nextId++, mode, owner: ME, name: n, validated: false, start: null, checkpoints: [], updatedAt: now() };
    db.routes.push(r);
    return serializeRoute(r, true);
  },
  'route:clone': ({ mode, id, name }) => {
    const original = loadOwned(mode, id);
    const n = validateName(name);
    if (countRoutes(mode) >= routeLimit(mode)) fail('route_limit');
    const r = { ...original, id: db.nextId++, owner: ME, name: n, validated: false, checkpoints: original.checkpoints.slice(), updatedAt: now() };
    db.routes.push(r);
    return serializeRoute(r, true);
  },
  'route:delete': ({ mode, id }) => { const r = loadOwned(mode, id); db.routes = db.routes.filter((x) => x !== r); return true; },
  'route:setStart': ({ mode, id }) => { const r = loadOwned(mode, id); r.start = randomPos(); return saveGeometry(r); },
  'route:addCheckpoint': ({ mode, id }) => {
    const r = loadOwned(mode, id);
    if (!r.start) fail('start_required');
    if (r.checkpoints.length >= 100) fail('checkpoint_limit');
    r.checkpoints.push(randomPos());
    return saveGeometry(r);
  },
  'route:moveCheckpoint': ({ mode, id, number }) => {
    const r = loadOwned(mode, id);
    if (!r.checkpoints[number - 1]) fail('checkpoint_not_found');
    r.checkpoints[number - 1] = randomPos();
    return saveGeometry(r);
  },
  'route:deleteCheckpoints': ({ mode, id, numbers }) => {
    const r = loadOwned(mode, id);
    if (!numbers || !numbers.length) fail('checkpoint_selection_empty');
    if (numbers.some((n) => !r.checkpoints[n - 1])) fail('checkpoint_not_found');
    r.checkpoints = r.checkpoints.filter((_, i) => !numbers.includes(i + 1));
    return saveGeometry(r);
  },
  'route:validate': ({ mode, id }) => {
    const r = loadOwned(mode, id);
    if (!r.start || !r.checkpoints.length) fail('route_incomplete');
    r.validated = true;
    return serializeRoute(r, true);
  },

  'races:list': ({ mode }) => {
    requireMode(mode);
    const manager = mode === 'illegal' && db.isManager;
    if (mode === 'illegal' && !manager) requireProfile('illegal');
    const races = [];
    const active = [];
    for (const r of db.races.filter((x) => x.mode === mode).sort((a, b) => a.scheduledAt - b.scheduledAt)) {
      const item = serializeRace(r, manager);
      if (r.status === 'scheduled') races.push(item);
      else if ((r.status === 'staging' || r.status === 'running') && (item.isOrganizer || item.isRegistered)) {
        item.live = r.live;
        active.push(item);
      }
    }
    return { races, active, now: now() };
  },
  'race:plan': (data) => {
    requireMode(data.mode);
    const r = loadOwned(data.mode, data.routeId);
    if (!r.validated) fail('route_not_validated');
    if (!data.scheduledAt) fail('date_required');
    if (data.scheduledAt < now() - 5 * 60000) fail('date_past');
    if (!data.pointsMinPlace || data.pointsMinPlace < 1) fail('min_place_invalid');
    const organizer = profileOf(data.mode);
    if (data.mode === 'legal' && !organizer) fail('no_profile');
    const id = db.nextId++;
    db.races.push(race({
      id, mode: data.mode, route: { ...r }, organizer: ME, organizerPseudo: organizer ? organizer.pseudo : null,
      scheduledAt: data.scheduledAt, type: data.type, laps: data.type === 'lap' ? data.laps : 1,
      maxParticipants: data.maxParticipants || null, pointsMinPlace: data.pointsMinPlace, cashprizes: data.cashprizes || [], entries: [],
    }));
    return { id };
  },
  'race:register': ({ mode, raceId }) => {
    requireMode(mode);
    const p = requireProfile(mode);
    const r = loadRaceFor(mode, raceId);
    if (r.status !== 'scheduled') fail('race_not_open');
    if (r.maxParticipants && r.entries.length >= r.maxParticipants) fail('race_full');
    if (r.entries.includes(p.pseudo)) fail('already_registered');
    r.entries.push(p.pseudo);
    return true;
  },
  'race:unregister': ({ mode, raceId }) => {
    requireMode(mode);
    const p = requireProfile(mode, true);
    const r = loadRaceFor(mode, raceId);
    if (!r.entries.includes(p.pseudo)) fail('not_registered');
    r.entries = r.entries.filter((x) => x !== p.pseudo);
    return true;
  },
  'race:start': (data) => {
    const r = organizedRace(data);
    if (r.status !== 'scheduled') fail('race_not_open');
    if (now() < r.scheduledAt) fail('race_too_early');
    if (!r.entries.length) fail('no_participants');
    r.status = 'staging';
    r.live = r.entries.map((pseudo, i) => ({ pseudo, position: i + 1, finished: false, progress: 0 }));
    return true;
  },
  'race:go': (data) => {
    const r = organizedRace(data);
    if (r.status !== 'staging') fail('race_not_staging');
    r.status = 'running';
    r.live = r.live.map((l, i) => ({ ...l, progress: 40 - i * 10 }));
    return true;
  },
  'race:end': (data) => {
    const r = organizedRace(data);
    if (r.status !== 'running') fail('race_not_running');
    const n = r.entries.length;
    r.status = 'finished';
    r.finishedAt = now();
    r.results = r.entries.map((pseudo, i) => {
      const position = i === 0 ? 1 : null;
      const points = position && position <= r.pointsMinPlace ? n - position + 1 : 0;
      const prize = position ? (r.cashprizes.find((c) => c.position === position) || {}).amount || 0 : 0;
      return { pseudo, status: position ? 'finished' : 'dnf', position, totalTime: position ? 201345 : 0, bestLap: position ? 98000 : null, points, prize };
    });
    return true;
  },
  'race:cancel': (data) => {
    const r = organizedRace(data);
    if (r.status !== 'scheduled' && r.status !== 'staging') fail('race_not_cancelable');
    r.status = 'canceled';
    return true;
  },

  'history:list': ({ mode, page = 1, search = '' }) => {
    historyAccess(mode);
    const q = search.trim().toLowerCase();
    const all = db.races
      .filter((r) => r.mode === mode && r.status === 'finished')
      .filter((r) => !q || r.route.name.toLowerCase().includes(q) || r.results.some((e) => e.pseudo.toLowerCase().includes(q)))
      .sort((a, b) => b.finishedAt - a.finishedAt);
    const pageSize = 10;
    const pages = Math.max(1, Math.ceil(all.length / pageSize));
    const p = Math.min(Math.max(1, page), pages);
    const items = all.slice((p - 1) * pageSize, p * pageSize).map((r) => ({
      id: r.id, routeName: r.route.name, date: r.finishedAt, type: r.type, laps: r.laps,
      cashprizeTotal: r.cashprizes.reduce((s, c) => s + c.amount, 0), participants: r.results.length,
      winner: (r.results.find((e) => e.position === 1) || {}).pseudo,
    }));
    return { items, total: all.length, page: p, pages, pageSize };
  },
  'history:get': ({ mode, raceId }) => {
    historyAccess(mode);
    const r = loadRaceFor(mode, raceId);
    if (r.status !== 'finished') fail('race_not_found');
    const scores = r.results.slice().sort((a, b) => (a.position || 999) - (b.position || 999));
    return {
      id: r.id, routeName: r.route.name, organizerPseudo: r.organizerPseudo, date: r.finishedAt, scheduledAt: r.scheduledAt,
      type: r.type, laps: r.laps, pointsMinPlace: r.pointsMinPlace, cashprizeTotal: r.cashprizes.reduce((s, c) => s + c.amount, 0),
      cashprizes: r.cashprizes, scores,
    };
  },

  'manage:stats': ({ board }) => {
    requireManager();
    const illegal = db.races.filter((r) => r.mode === 'illegal');
    const totals = {};
    for (const r of illegal.filter((x) => x.status === 'finished')) {
      for (const e of r.results) totals[e.pseudo] = (totals[e.pseudo] || 0) + (board === 'earnings' ? e.prize : e.points);
    }
    const top = Object.entries(totals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([pseudo, value], i) => ({ rank: i + 1, pseudo, value }));
    return {
      races: illegal.filter((r) => r.status !== 'canceled').length,
      finishedRaces: illegal.filter((r) => r.status === 'finished').length,
      upcomingRaces: illegal.filter((r) => ['scheduled', 'staging', 'running'].includes(r.status)).length,
      usableRoutes: db.routes.filter((r) => r.mode === 'illegal' && r.validated).length,
      board: board === 'earnings' ? 'earnings' : 'points', top,
    };
  },
  'manage:setPin': ({ pin }) => {
    requireManager();
    if (!/^\d{4,8}$/.test(pin || '')) fail('pin_invalid');
    db.pin = pin;
    return true;
  },
  'manage:players': () => {
    requireManager();
    return db.profiles.filter((p) => p.mode === 'illegal').sort((a, b) => a.pseudo.localeCompare(b.pseudo)).map((p) => {
      const s = stats(p.pseudo, 'illegal');
      return { id: p.id, pseudo: p.pseudo, createdAt: p.createdAt, points: s.points, races: s.races, ban: banInfo(p) };
    });
  },
  'manage:player': ({ profileId }) => {
    requireManager();
    const p = db.profiles.find((x) => x.id === profileId && x.mode === 'illegal');
    if (!p) fail('player_not_found');
    const out = serializeProfile(p, true);
    out.recent = db.races.filter((r) => r.mode === 'illegal' && r.status === 'finished' && r.results.some((e) => e.pseudo === p.pseudo))
      .slice(0, 10).map((r) => {
        const e = r.results.find((x) => x.pseudo === p.pseudo);
        return { id: r.id, routeName: r.route.name, date: r.finishedAt, status: e.status, position: e.position, totalTime: e.totalTime, points: e.points, prize: e.prize };
      });
    return out;
  },
  'manage:ban': ({ profileId, bannedUntil, reason }) => {
    requireManager();
    const p = db.profiles.find((x) => x.id === profileId && x.mode === 'illegal');
    if (!p) fail('player_not_found');
    if (bannedUntil && bannedUntil <= now()) fail('ban_date_past');
    p.bannedUntil = bannedUntil || null;
    p.permanent = !bannedUntil;
    p.reason = reason || null;
    return serializeProfile(p, true);
  },
  'manage:unban': ({ profileId }) => {
    requireManager();
    const p = db.profiles.find((x) => x.id === profileId && x.mode === 'illegal');
    if (!p) fail('player_not_found');
    p.bannedUntil = null;
    p.permanent = false;
    p.reason = null;
    return serializeProfile(p, true);
  },
};

let previewId = null;

export async function handleNui(event, data) {
  await new Promise((r) => setTimeout(r, 120));
  if (event === 'close') return true;
  if (event === 'preview') {
    previewId = data.route ? data.route.id : null;
    return { ok: true, data: { activeId: previewId } };
  }
  if (event !== 'rpc') return { ok: false, error: 'unknown_action' };
  const handler = handlers[data.name];
  if (!handler) return { ok: false, error: 'unknown_action' };
  try {
    return { ok: true, data: JSON.parse(JSON.stringify(handler(data.data || {}) ?? null)) };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.code };
    console.error(e);
    return { ok: false, error: 'internal' };
  }
}

export const mockHandlers = handlers;
export const mockDb = db;
