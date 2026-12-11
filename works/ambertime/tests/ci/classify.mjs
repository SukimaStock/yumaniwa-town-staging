import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

export const isSha = value => /^[0-9a-f]{40}$/.test(value ?? '');
const lightWorkPath = /^works\/ambertime\/(?:fonts\/|images\/|art\/|design\/).+/;
const visualExtension = /\.(?:png|gif|webp|jpe?g|svg|ttf|woff2?|md)$/i;
const directSurface = /^(?:w|en\/w|assets\/works)\/ambertime(?:[./-]|$)/i;
const flavorDependency = /^works\/ambertime-flavor-lab-v02\/(?:bridge|model)\.mjs$/;

export function classify(paths, releaseCandidate = false) {
  if (releaseCandidate) return {tier: 3, reason: 'release-candidate'};
  let tier = 0;
  for (const path of paths) {
    if (path.startsWith('works/ambertime/')) {
      if (lightWorkPath.test(path) && visualExtension.test(path)) tier = Math.max(tier, 1);
      else tier = 2;
    } else if (directSurface.test(path) || flavorDependency.test(path) || path === '.github/workflows/ambertime-qa.yml') {
      tier = 2;
    } else if (/^works\/[^/]+\//.test(path) || /^\.change-plans\//.test(path)) {
      // Other work-local files and immutable plan records are independent.
      continue;
    } else {
      // Root and common paths may enter the bundle, export or delivery chain.
      tier = 2;
    }
  }
  return {tier, reason: tier === 2 ? 'runtime-shared-or-unclassified' : tier === 1 ? 'work-assets-or-docs' : 'unrelated'};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head, release] = process.argv.slice(2);
  if (!isSha(base) || !isSha(head) || !['true', 'false'].includes(release)) {
    throw Error('Expected exact base and candidate SHAs and a release boolean');
  }
  const output = execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', base + '...' + head, '--'], {
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  const paths = output.split('\0').filter(Boolean);
  const result = classify(paths, release === 'true');
  console.log(JSON.stringify({...result, changedPaths: paths.length, base, head}));
}
