import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { releasePaths } from './release-paths.mjs';
import { releaseVersion } from './release-version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { tag, version } = releaseVersion(root);
const { output } = releasePaths(root, tag, process.argv[2], process.env.CARGO_TARGET_DIR);

const build = spawnSync(
  process.execPath,
  [join(root, 'scripts/build.mjs'), ...(process.argv[2] ? [process.argv[2]] : [])],
  { cwd: root, stdio: 'inherit' },
);
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const installer = join(output, `Pomo-Restbank-${version}-setup.exe`);
console.log(`Launching installer: ${installer}`);
const launch = spawnSync('cmd', ['/c', 'start', '', installer], {
  cwd: root,
  stdio: 'inherit',
});
if (launch.error) throw launch.error;
process.exitCode = launch.status ?? 0;
