import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import fr from './fr.js';
import en from './en.js';

const resourceRoot = fileURLToPath(new URL('../../../', import.meta.url));

function luaErrorCodes() {
  const codes = new Set();
  for (const dir of ['shared', 'server', 'client']) {
    for (const file of readdirSync(join(resourceRoot, dir)).filter((f) => f.endsWith('.lua'))) {
      const src = readFileSync(join(resourceRoot, dir, file), 'utf8');
      for (const m of src.matchAll(/(?:return nil, |Fail\(|error = )'([a-z_]+)'/g)) codes.add(m[1]);
    }
  }
  return [...codes];
}

function keys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}

describe('locales', () => {
  it('fr and en define exactly the same keys', () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });

  it('every error code returned by the Lua code is translated', () => {
    const codes = luaErrorCodes();
    expect(codes.length).toBeGreaterThan(30);
    for (const code of codes) {
      expect(fr.errors[code], code).toBeTypeOf('string');
    }
  });
});
