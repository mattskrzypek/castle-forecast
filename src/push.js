// Commits data/ and pushes it to origin/main. Anything that fails to go out
// stays committed locally and is sent by the next call.
import { execFileSync } from 'node:child_process';

export function pushData(root, message) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim();
  git('add', '--', 'data');
  if (git('diff', '--cached', '--name-only', '--', 'data')) git('commit', '-q', '-m', message, '--', 'data');
  if (git('rev-list', '--count', 'origin/main..HEAD') === '0') return false;
  git('fetch', '-q', 'origin', 'main');
  try {
    git('rebase', '-q', 'origin/main');
  } catch (err) {
    git('rebase', '--abort');
    throw err;
  }
  git('push', '-q', 'origin', 'HEAD:main');
  return true;
}
