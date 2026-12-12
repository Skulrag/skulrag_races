import { describe, expect, it } from 'vitest';
import { buildPalette, hexToRgb, SHADES } from './theme.js';
import { cashprizeTotal, formatTime, fromLocalInput, toLocalInput } from './format.js';
import { createNav, entryUrl, navReducer, navSection } from './nav.js';
import { handleNui, mockHandlers } from './mock.js';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

describe('mock backend', () => {
  it('implements every server RPC (keeps `npm run dev` faithful)', () => {
    const dir = fileURLToPath(new URL('../../../server/', import.meta.url));
    const names = readdirSync(dir).filter((f) => f.endsWith('.lua'))
      .flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/RPC\.register\('([^']+)'/g)].map((m) => m[1]));
    expect(names.length).toBeGreaterThan(20);
    expect(Object.keys(mockHandlers).sort()).toEqual([...new Set(names)].sort());
  });

  it('hides ghost races until the right PIN is entered', async () => {
    const call = async (name, data) => handleNui('rpc', { name, data });
    const locked = (await call('races:list', {})).data.races.find((r) => r.id === 12);
    expect(locked).toEqual({ id: 12, status: 'scheduled', ghost: true, locked: true });
    expect(await call('race:register', { raceId: 12 })).toEqual({ ok: false, error: 'race_locked' });
    expect(await call('race:unlock', { raceId: 12, pin: '9999' })).toEqual({ ok: false, error: 'pin_wrong' });
    const res = await call('race:unlock', { raceId: 12, pin: '1234' });
    expect(res.ok).toBe(true);
    expect(res.data.routeName).toBe('Tunnel Run');
    expect(res.data.pin).toBeUndefined();
    expect((await call('race:register', { raceId: 12 })).ok).toBe(true);
  });

  it('blurs ghost races of the history the player did not take part in', async () => {
    const { data } = await handleNui('rpc', { name: 'history:list', data: { page: 1 } });
    const locked = data.items.find((r) => r.locked);
    expect(locked).toEqual({ id: locked.id, ghost: true, locked: true });
    expect(data.items.some((r) => r.ghost && !r.locked)).toBe(true);
    expect(await handleNui('rpc', { name: 'history:get', data: { raceId: locked.id } })).toEqual({ ok: false, error: 'race_locked' });
  });

  it('unlocks a finished ghost race of the history with its PIN', async () => {
    const call = async (name, data) => handleNui('rpc', { name, data });
    const locked = (await call('history:list', { page: 1 })).data.items.find((r) => r.locked);
    expect((await call('race:unlock', { raceId: locked.id, pin: '0000' })).ok).toBe(true);
    expect((await call('history:get', { raceId: locked.id })).ok).toBe(true);
    const items = (await call('history:list', { page: 1 })).data.items;
    expect(items.find((r) => r.id === locked.id).locked).toBe(false);
  });
});

describe('theme', () => {
  it('parses short and long hex colors', () => {
    expect(hexToRgb('#22c55e')).toEqual([34, 197, 94]);
    expect(hexToRgb('fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('nope')).toBeNull();
  });

  it('builds a full palette around the configured color', () => {
    const palette = buildPalette('#3b82f6');
    expect(Object.keys(palette).map(Number)).toEqual(SHADES);
    expect(palette[500]).toEqual([59, 130, 246]);
    const lum = (rgb) => rgb[0] + rgb[1] + rgb[2];
    for (let i = 1; i < SHADES.length; i++) {
      expect(lum(palette[SHADES[i]])).toBeLessThanOrEqual(lum(palette[SHADES[i - 1]]));
    }
  });

  it('rejects invalid colors', () => {
    expect(buildPalette('')).toBeNull();
  });
});

describe('format', () => {
  it('formats race times', () => {
    expect(formatTime(0)).toBe('00:00.000');
    expect(formatTime(83456)).toBe('01:23.456');
    expect(formatTime(3725001)).toBe('62:05.001');
  });

  it('round-trips datetime-local values', () => {
    const ms = new Date(2030, 4, 6, 21, 30).getTime();
    expect(toLocalInput(ms)).toBe('2030-05-06T21:30');
    expect(fromLocalInput(toLocalInput(ms))).toBe(ms);
    expect(fromLocalInput('')).toBeNull();
  });

  it('sums only valid cashprize amounts', () => {
    expect(cashprizeTotal([{ amount: '500' }, { amount: '' }, { amount: '-3' }, { amount: 250 }])).toBe(750);
  });
});

describe('navigation', () => {
  const races = { page: 'races', params: {} };
  const routes = { page: 'routes', params: {} };
  const route = { page: 'route', params: { id: 4 } };

  it('supports back / forward like a browser', () => {
    let s = createNav(races);
    s = navReducer(s, { type: 'push', entry: routes });
    s = navReducer(s, { type: 'push', entry: route });
    s = navReducer(s, { type: 'back' });
    expect(s.stack[s.index]).toEqual(routes);
    s = navReducer(s, { type: 'forward' });
    expect(s.stack[s.index]).toEqual(route);
    s = navReducer(s, { type: 'back' });
    s = navReducer(s, { type: 'push', entry: races });
    expect(s.stack.length).toBe(3);
    expect(navReducer(s, { type: 'forward' })).toBe(s);
  });

  it('ignores pushing the current page', () => {
    const s = createNav(races);
    expect(navReducer(s, { type: 'push', entry: { ...races } })).toBe(s);
  });

  it('builds fake urls and highlights the right section', () => {
    expect(entryUrl(route, 'races.ls')).toBe('https://races.ls/routes/4');
    expect(entryUrl({ page: 'race', params: { id: 9 } }, 'races.ls')).toBe('https://races.ls/history/9');
    expect(navSection({ page: 'race', params: { id: 9 } })).toBe('history');
    expect(navSection(route)).toBe('routes');
  });
});
