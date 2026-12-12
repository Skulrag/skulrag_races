// In-memory backend used when the UI runs in a regular browser (npm run dev). Mirrors the server RPC contract.

const now = () => Date.now();
const H = 3600 * 1000;
const ME = 'me';
const PIN_ATTEMPTS = 3;
const PIN_LOCKOUT = 60 * 1000;

const db = {
  profiles: [
    { id: 1, identifier: ME, pseudo: 'Skul', createdAt: now() - 30 * 24 * H },
    { id: 2, identifier: 'a', pseudo: 'Nova', createdAt: now() - 20 * 24 * H },
    { id: 3, identifier: 'b', pseudo: 'Shadow', createdAt: now() - 10 * 24 * H },
  ],
  routes: [
    route(1, ME, 'Vinewood Loop', 6, true),
    route(2, ME, 'Port de Los Santos', 3, false),
    route(3, 'b', 'Tunnel Run', 5, true),
  ],
  races: [],
  unlocked: new Set(),
  pinFails: { count: 0, lockedUntil: 0 },
  nextId: 100,
};

function route(id, owner, name, count, validated) {
  const start = { x: 120.5, y: -560.2, z: 30.1, h: 90 };
  const checkpoints = Array.from({ length: count }, (_, i) => ({ x: 120.5 + (i + 1) * 180, y: -560.2 + (i % 2) * 120, z: 30 }));
  return { id, owner, name, validated, start, checkpoints, updatedAt: now() - id * H };
}

function seedRaces() {
  const [r1, , r3] = db.routes;
  db.races.push(
    race({ id: 10, route: r1, organizer: 'a', organizerPseudo: 'Nova', scheduledAt: now() + 2 * H, type: 'lap', laps: 3, maxParticipants: 8, pointsMinPlace: 3, cashprizes: [{ position: 1, amount: 5000 }, { position: 2, amount: 2500 }], entries: ['Nova'] }),
    race({ id: 11, route: r1, organizer: ME, organizerPseudo: 'Skul', scheduledAt: now() - 60000, type: 'sprint', laps: 1, maxParticipants: null, pointsMinPlace: 5, cashprizes: [], entries: ['Skul', 'Nova'] }),
    // Ghost race of another player, PIN 1234 (test the unlock in the browser).
    race({ id: 12, route: r3, organizer: 'b', organizerPseudo: 'Shadow', scheduledAt: now() + 5 * H, type: 'sprint', laps: 1, maxParticipants: 6, pointsMinPlace: 3, cashprizes: [{ position: 1, amount: 25000 }], entries: ['Shadow'], ghost: true, pin: '1234' }),
    race({ id: 13, route: r1, organizer: ME, organizerPseudo: 'Skul', scheduledAt: now() + 26 * H, type: 'lap', laps: 2, maxParticipants: 10, pointsMinPlace: 3, cashprizes: [], entries: [], ghost: true, pin: '4242' }),
  );
  for (let i = 0; i < 23; i++) {
    const ghost = i % 3 === 0;
    // Ghost races 0, 6, 12... include me: readable. The others are locked for me.
    const pseudos = ghost && i % 2 ? ['Shadow', 'Nova', 'Rex'] : ['Skul', 'Nova', 'Blaze', 'Rex'];
    const n = pseudos.length;
    const mine = i === 4 || i === 9;
    db.races.push(race({
      id: 200 + i, route: ghost ? r3 : r1, organizer: mine ? ME : 'a', organizerPseudo: mine ? 'Skul' : 'Nova',
      scheduledAt: now() - (i + 1) * 24 * H, type: i % 2 ? 'lap' : 'sprint', laps: i % 2 ? 2 : 1, maxParticipants: null,
      pointsMinPlace: 2, cashprizes: i % 4 === 0 ? [{ position: 1, amount: 10000 }] : [], status: 'finished',
      finishedAt: now() - (i + 1) * 24 * H + H, ghost, pin: ghost ? '0000' : null,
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
  return { status: 'scheduled', live: [], ghost: false, pin: null, ...r, entries: r.entries || (r.results || []).map((x) => x.pseudo) };
}
seedRaces();

class Fail extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = (code) => { throw new Fail(code); };

const myProfile = () => db.profiles.find((p) => p.identifier === ME);
const myPseudo = () => (myProfile() || {}).pseudo;
function requireProfile() {
  const p = myProfile();
  if (!p) fail('no_profile');
  return p;
}

function stats(pseudo) {
  const s = { races: 0, wins: 0, finished: 0, earnings: 0, points: 0, bestTime: null, bestLap: null };
  for (const r of db.races) {
    if (r.status !== 'finished') continue;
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
  const out = { id: p.id, pseudo: p.pseudo, createdAt: p.createdAt };
  if (withStats) out.stats = stats(p.pseudo);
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

function loadOwned(id) {
  requireProfile();
  const r = db.routes.find((x) => x.id === id && x.owner === ME);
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

const ROUTE_LIMIT = 10;
const countRoutes = () => db.routes.filter((r) => r.owner === ME).length;

const isEntrant = (r) => !!myPseudo() && (r.entries.includes(myPseudo()) || (r.results || []).some((e) => e.pseudo === myPseudo()));
const canSee = (r) => !r.ghost || r.organizer === ME || db.unlocked.has(r.id) || isEntrant(r);

function serializeRace(r) {
  const organizer = r.organizer === ME;
  const totalCash = r.cashprizes.reduce((s, c) => s + c.amount, 0);
  return {
    id: r.id, status: r.status, ghost: r.ghost, locked: false, pin: organizer && r.ghost ? r.pin : undefined,
    routeName: r.route.name, organizerPseudo: r.organizerPseudo, isOrganizer: organizer,
    scheduledAt: r.scheduledAt, type: r.type, laps: r.laps, maxParticipants: r.maxParticipants, participantsCount: r.entries.length,
    participants: r.entries, pointsMinPlace: r.pointsMinPlace, cashprizeTotal: totalCash, checkpointCount: r.route.checkpoints.length,
    distance: routeDistance(r.route) * (r.type === 'lap' ? r.laps : 1), isRegistered: !!myPseudo() && r.entries.includes(myPseudo()),
    canStart: organizer && r.status === 'scheduled' && now() >= r.scheduledAt,
  };
}

function loadRace(raceId) {
  const r = db.races.find((x) => x.id === raceId);
  if (!r) fail('race_not_found');
  return r;
}
function organizedRace({ raceId }) {
  const r = loadRace(raceId);
  if (r.organizer !== ME) fail('not_organizer');
  return r;
}

function paginate(all, page, map) {
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(all.length / pageSize));
  const p = Math.min(Math.max(1, page), pages);
  return { items: all.slice((p - 1) * pageSize, p * pageSize).map(map), total: all.length, page: p, pages, pageSize };
}

const handlers = {
  'session:get': () => ({
    now: now(), locale: 'fr', accentColor: '#22c55e', domain: 'races.ls',
    limits: { maxRoutes: ROUTE_LIMIT, routeNameMax: 40, maxCheckpoints: 100, pseudoMin: 3, pseudoMax: 20, pinMin: 4, pinMax: 8, maxLaps: 50, maxParticipants: 64, maxCashprizeLines: 20, historyPageSize: 10 },
    profile: serializeProfile(myProfile(), false),
  }),

  'profile:get': () => serializeProfile(myProfile(), true),
  'profile:create': ({ pseudo }) => {
    const p = (pseudo || '').trim();
    if (!p) fail('pseudo_required');
    if (p.length < 3 || p.length > 20) fail('pseudo_length');
    if (!/^[\w\-.]+$/.test(p)) fail('pseudo_chars');
    if (myProfile()) fail('profile_exists');
    if (db.profiles.some((x) => x.pseudo.toLowerCase() === p.toLowerCase())) fail('pseudo_taken');
    const profile = { id: db.nextId++, identifier: ME, pseudo: p, createdAt: now() };
    db.profiles.push(profile);
    return serializeProfile(profile, true);
  },
  'profile:organized': ({ page = 1 }) => {
    requireProfile();
    const all = db.races.filter((r) => r.organizer === ME).sort((a, b) => b.scheduledAt - a.scheduledAt);
    return paginate(all, page, (r) => ({
      id: r.id, routeName: r.route.name, status: r.status, scheduledAt: r.scheduledAt, finishedAt: r.finishedAt || null,
      type: r.type, laps: r.laps, cashprizeTotal: r.cashprizes.reduce((s, c) => s + c.amount, 0),
      participants: r.entries.length, ghost: r.ghost, pin: r.ghost ? r.pin : undefined,
    }));
  },

  'routes:list': () => {
    requireProfile();
    const list = db.routes.filter((r) => r.owner === ME).sort((a, b) => b.updatedAt - a.updatedAt).map((r) => serializeRoute(r, false));
    return { routes: list, limit: ROUTE_LIMIT };
  },
  'route:get': ({ id }) => serializeRoute(loadOwned(id), true),
  'route:create': ({ name }) => {
    requireProfile();
    const n = validateName(name);
    if (countRoutes() >= ROUTE_LIMIT) fail('route_limit');
    const r = { id: db.nextId++, owner: ME, name: n, validated: false, start: null, checkpoints: [], updatedAt: now() };
    db.routes.push(r);
    return serializeRoute(r, true);
  },
  'route:clone': ({ id, name }) => {
    const original = loadOwned(id);
    const n = validateName(name);
    if (countRoutes() >= ROUTE_LIMIT) fail('route_limit');
    const r = { ...original, id: db.nextId++, owner: ME, name: n, validated: false, checkpoints: original.checkpoints.slice(), updatedAt: now() };
    db.routes.push(r);
    return serializeRoute(r, true);
  },
  'route:delete': ({ id }) => { const r = loadOwned(id); db.routes = db.routes.filter((x) => x !== r); return true; },
  'route:setStart': ({ id }) => { const r = loadOwned(id); r.start = randomPos(); return saveGeometry(r); },
  'route:addCheckpoint': ({ id }) => {
    const r = loadOwned(id);
    if (!r.start) fail('start_required');
    if (r.checkpoints.length >= 100) fail('checkpoint_limit');
    r.checkpoints.push(randomPos());
    return saveGeometry(r);
  },
  'route:moveCheckpoint': ({ id, number }) => {
    const r = loadOwned(id);
    if (!r.checkpoints[number - 1]) fail('checkpoint_not_found');
    r.checkpoints[number - 1] = randomPos();
    return saveGeometry(r);
  },
  'route:deleteCheckpoints': ({ id, numbers }) => {
    const r = loadOwned(id);
    if (!numbers || !numbers.length) fail('checkpoint_selection_empty');
    if (numbers.some((n) => !r.checkpoints[n - 1])) fail('checkpoint_not_found');
    r.checkpoints = r.checkpoints.filter((_, i) => !numbers.includes(i + 1));
    return saveGeometry(r);
  },
  'route:validate': ({ id }) => {
    const r = loadOwned(id);
    if (!r.start || !r.checkpoints.length) fail('route_incomplete');
    r.validated = true;
    return serializeRoute(r, true);
  },

  'races:list': () => {
    const races = [];
    const active = [];
    for (const r of db.races.slice().sort((a, b) => a.scheduledAt - b.scheduledAt)) {
      if (!canSee(r)) {
        if (r.status === 'scheduled') races.push({ id: r.id, status: r.status, ghost: true, locked: true });
        continue;
      }
      const item = serializeRace(r);
      if (r.status === 'scheduled') races.push(item);
      else if ((r.status === 'staging' || r.status === 'running') && (item.isOrganizer || item.isRegistered)) {
        item.live = r.live;
        active.push(item);
      }
    }
    return { races, active, now: now() };
  },
  'race:unlock': ({ raceId, pin }) => {
    const r = loadRace(raceId);
    if (r.status !== 'scheduled' && r.status !== 'finished') fail('race_not_found');
    if (!canSee(r)) {
      if (db.pinFails.lockedUntil > now()) fail('pin_locked');
      if (String(pin || '') !== r.pin) {
        db.pinFails.count++;
        if (db.pinFails.count >= PIN_ATTEMPTS) {
          db.pinFails = { count: 0, lockedUntil: now() + PIN_LOCKOUT };
          fail('pin_locked');
        }
        fail('pin_wrong');
      }
      db.pinFails.count = 0;
      db.unlocked.add(r.id);
    }
    return serializeRace(r);
  },
  'race:plan': (data) => {
    const organizer = requireProfile();
    const r = loadOwned(data.routeId);
    if (!r.validated) fail('route_not_validated');
    if (!data.scheduledAt) fail('date_required');
    if (data.scheduledAt < now() - 5 * 60000) fail('date_past');
    if (!data.pointsMinPlace || data.pointsMinPlace < 1) fail('min_place_invalid');
    if (data.ghost && !/^\d{4,8}$/.test(String(data.pin || ''))) fail('pin_invalid');
    const id = db.nextId++;
    db.races.push(race({
      id, route: { ...r }, organizer: ME, organizerPseudo: organizer.pseudo,
      scheduledAt: data.scheduledAt, type: data.type, laps: data.type === 'lap' ? data.laps : 1,
      maxParticipants: data.maxParticipants || null, pointsMinPlace: data.pointsMinPlace, cashprizes: data.cashprizes || [], entries: [],
      ghost: !!data.ghost, pin: data.ghost ? String(data.pin) : null,
    }));
    return { id };
  },
  'race:register': ({ raceId }) => {
    const p = requireProfile();
    const r = loadRace(raceId);
    if (r.status !== 'scheduled') fail('race_not_open');
    if (!canSee(r)) fail('race_locked');
    if (r.maxParticipants && r.entries.length >= r.maxParticipants) fail('race_full');
    if (r.entries.includes(p.pseudo)) fail('already_registered');
    r.entries.push(p.pseudo);
    return true;
  },
  'race:unregister': ({ raceId }) => {
    const p = requireProfile();
    const r = loadRace(raceId);
    if (r.status !== 'scheduled') fail('race_not_open');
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
    db.unlocked.delete(r.id);
    return true;
  },

  'history:list': ({ page = 1, search = '' }) => {
    const q = search.trim().toLowerCase();
    const all = db.races
      .filter((r) => r.status === 'finished')
      .filter((r) => !q || (canSee(r) && (r.route.name.toLowerCase().includes(q) || r.results.some((e) => e.pseudo.toLowerCase().includes(q)))))
      .sort((a, b) => b.finishedAt - a.finishedAt);
    return paginate(all, page, (r) => (canSee(r) ? {
      id: r.id, ghost: r.ghost, locked: false, routeName: r.route.name, date: r.finishedAt, type: r.type, laps: r.laps,
      cashprizeTotal: r.cashprizes.reduce((s, c) => s + c.amount, 0), participants: r.results.length,
      winner: (r.results.find((e) => e.position === 1) || {}).pseudo,
    } : { id: r.id, ghost: true, locked: true }));
  },
  'history:get': ({ raceId }) => {
    const r = loadRace(raceId);
    if (r.status !== 'finished') fail('race_not_found');
    if (!canSee(r)) fail('race_locked');
    const scores = r.results.slice().sort((a, b) => (a.position || 999) - (b.position || 999));
    return {
      id: r.id, ghost: r.ghost, routeName: r.route.name, organizerPseudo: r.organizerPseudo, date: r.finishedAt, scheduledAt: r.scheduledAt,
      type: r.type, laps: r.laps, pointsMinPlace: r.pointsMinPlace, cashprizeTotal: r.cashprizes.reduce((s, c) => s + c.amount, 0),
      cashprizes: r.cashprizes, scores,
    };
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
