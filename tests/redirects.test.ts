/**
 * Every site-relative redirect target must exist in the build. A rule pointing
 * at a page that is no longer generated sends visitors to a 404 through a 301,
 * which is worse than not redirecting at all.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { REDIRECTS } from '../infra/redirects';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const skip = existsSync(join(dist, 'index.html')) ? false : 'run pnpm run build first';

test('every rule is a site path with a target, or a 410', () => {
  const rules = Object.entries(REDIRECTS);
  assert(rules.length > 0, 'infra/redirects.ts declares no redirects');
  for (const [from, rule] of rules) {
    assert(from.startsWith('/'), `${from} is not a site path`);
    assert(rule.status === 410 || rule.to, `${from} has no target`);
  }
});

test('no rule redirects a path to itself', () => {
  for (const [from, rule] of Object.entries(REDIRECTS)) {
    assert.notEqual(from, rule.to, `${from} redirects to itself`);
  }
});

test('every site-relative target exists in the build', { skip }, () => {
  for (const [from, rule] of Object.entries(REDIRECTS)) {
    if (!rule.to?.startsWith('/')) continue;
    const clean = rule.to.split('?')[0]!;
    const candidates = [`${clean}.html`, join(clean, 'index.html'), clean === '/' ? 'index.html' : clean];
    assert(
      candidates.some((candidate) => existsSync(join(dist, candidate))),
      `${from} -> ${rule.to} is not in the build`,
    );
  }
});
