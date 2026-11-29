// Lua test runner (Lua 5.4 through wasmoon, no native Lua install needed).
//  1. Compiles every .lua file of the resource (syntax check).
//  2. Runs every tests/lua/*_spec.lua file with the tiny harness in tests/lua/harness.lua.
import { LuaFactory } from 'wasmoon';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const IGNORED = new Set(['node_modules', 'web', 'html', '.git', '.github']);

function listLua(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (IGNORED.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listLua(full));
    else if (name.endsWith('.lua')) out.push(full);
  }
  return out;
}

const factory = new LuaFactory();
let failures = 0;

// 1. Syntax check -------------------------------------------------------------------------------
{
  const lua = await factory.createEngine();
  for (const file of listLua(root)) {
    const rel = relative(root, file).replaceAll('\\', '/');
    lua.global.set('SRC', readFileSync(file, 'utf8'));
    lua.global.set('NAME', '=' + rel);
    const err = await lua.doString('local f, e = load(SRC, NAME) return e');
    if (err) {
      failures++;
      console.log(`\x1b[31m✗ syntax\x1b[0m ${err}`);
    } else {
      console.log(`\x1b[32m✓ syntax\x1b[0m ${rel}`);
    }
  }
  lua.global.close();
}

// 2. Specs --------------------------------------------------------------------------------------
const specDir = join(here, 'lua');
for (const spec of readdirSync(specDir).filter((f) => f.endsWith('_spec.lua'))) {
  const lua = await factory.createEngine();
  lua.global.set('ROOT', root.replaceAll('\\', '/'));
  lua.global.set('readFile', (path) => readFileSync(path, 'utf8'));
  await lua.doString(readFileSync(join(specDir, 'harness.lua'), 'utf8'));
  try {
    await lua.doString(readFileSync(join(specDir, spec), 'utf8'));
    const result = await lua.doString('return Harness.report()');
    const [passed, failed, lines] = [result.passed, result.failed, result.lines];
    console.log(`\n\x1b[1m${spec}\x1b[0m`);
    for (const line of Object.values(lines ?? {})) console.log('  ' + line);
    failures += failed;
    console.log(`  ${passed} passed, ${failed} failed`);
  } catch (e) {
    failures++;
    console.log(`\x1b[31m✗ ${spec} crashed:\x1b[0m ${e.message}`);
  }
  lua.global.close();
}

console.log(failures === 0 ? '\n\x1b[32mAll Lua tests passed\x1b[0m' : `\n\x1b[31m${failures} failure(s)\x1b[0m`);
process.exit(failures === 0 ? 0 : 1);
