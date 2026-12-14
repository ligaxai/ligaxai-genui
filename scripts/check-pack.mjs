#!/usr/bin/env node
/**
 * Check what `publish-packages.mjs pack <dir>` produced before anything can be published from it.
 *
 *   node scripts/check-pack.mjs <dir>
 *
 * Every tarball must say Apache-2.0, publish publicly, name this repository (npm provenance refuses
 * a version whose `repository.url` is not the repository that built it), have no `workspace:`
 * range left, and carry the repository's own LICENSE and NOTICE, byte for byte. Run by CI on every
 * pull request.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dir = process.argv[2];
if (!dir || process.argv[3]) {
  console.error('usage: node scripts/check-pack.mjs <dir>');
  process.exit(2);
}

const read = (file, member) =>
  execFileSync('tar', ['-xOzf', join(resolve(dir), file), `package/${member}`], {
    encoding: 'utf8',
  });

const manifest = JSON.parse(readFileSync(join(resolve(dir), 'manifest.json'), 'utf8'));
const problems = [];
for (const { name, file } of manifest) {
  const pkg = JSON.parse(read(file, 'package.json'));
  if (pkg.license !== 'Apache-2.0') problems.push(`${name}: license is ${pkg.license}`);
  if (pkg.publishConfig?.access !== 'public')
    problems.push(`${name}: publishConfig.access is not public`);
  if (!String(pkg.repository?.url).includes('github.com/ligaxai/ligaxai-genui')) {
    problems.push(`${name}: repository.url must name ligaxai/ligaxai-genui`);
  }
  if (JSON.stringify(pkg).includes('workspace:'))
    problems.push(`${name}: a workspace: range is left`);
  for (const member of ['LICENSE', 'NOTICE']) {
    let packed = null;
    try {
      packed = read(file, member);
    } catch {
      problems.push(`${name}: ${member} is missing from the tarball`);
      continue;
    }
    if (packed !== readFileSync(join(ROOT, member), 'utf8')) {
      problems.push(`${name}: the packed ${member} differs from the repository copy`);
    }
  }
}
if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}
console.log(`ok: ${manifest.map((p) => `${p.name}@${p.version}`).join(', ')}`);
