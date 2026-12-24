import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [command, target, ...args] = process.argv.slice(2);
const appTargets = ['all', 'staff', 'shipper', 'customer'];
if (!['dev', 'build', 'preview'].includes(command) ||
    !['all-targets', ...appTargets].includes(target)) {
  console.error('Usage: node scripts/run-target.mjs <dev|build|preview> <all|all-targets|staff|shipper|customer>');
  process.exit(1);
}

const frontend = new URL('../', import.meta.url);
const vite = fileURLToPath(new URL('node_modules/vite/bin/vite.js', frontend));
for (const appTarget of target === 'all-targets' ? appTargets : [target]) {
  const result = spawnSync(process.execPath, [vite, command, ...args], {
    cwd: fileURLToPath(frontend),
    env: { ...process.env, VITE_APP_TARGET: appTarget },
    stdio: 'inherit',
  });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
