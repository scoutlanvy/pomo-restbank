import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { developmentVersion } from './dev-version.mjs';
import { releasePaths } from './release-paths.mjs';
import { releaseVersion } from './release-version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmCli =
  process.env.npm_execpath ??
  join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');

function run(program, args, cwd = root, env = process.env) {
  const result =
    program === 'npm'
      ? spawnSync(process.execPath, [npmCli, ...args], { cwd, env, stdio: 'inherit' })
      : spawnSync(program, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function launchInstaller(installerPath) {
  console.log(`Launching installer: ${installerPath}`);
  const launch = spawnSync('cmd', ['/c', 'start', '', installerPath], {
    cwd: root,
    stdio: 'inherit',
  });
  if (launch.error) throw launch.error;
  process.exitCode = launch.status ?? 0;
}

let release = null;
try {
  release = releaseVersion(root);
} catch {
  // No release tag on HEAD: fall back to a fast local NSIS build.
}

if (release) {
  const { tag, version } = release;
  const { output } = releasePaths(root, tag, process.argv[2], process.env.CARGO_TARGET_DIR);
  const build = spawnSync(
    process.execPath,
    [join(root, 'scripts/build.mjs'), ...(process.argv[2] ? [process.argv[2]] : [])],
    { cwd: root, stdio: 'inherit' },
  );
  if (build.error) throw build.error;
  if (build.status !== 0) process.exit(build.status ?? 1);
  launchInstaller(join(output, `Pomo-Restbank-${version}-setup.exe`));
} else {
  const baseConfig = JSON.parse(
    await readFile(join(root, 'desktop/src-tauri/tauri.conf.json'), 'utf8'),
  );
  const version = developmentVersion(root, baseConfig.version);
  const { target } = releasePaths(root, 'local', undefined, process.env.CARGO_TARGET_DIR);
  const env = { ...process.env, CARGO_TARGET_DIR: target };
  console.log(`Local install build version: ${version}`);
  console.log(`Reusable build cache: ${target}`);

  run('npm', ['--prefix', 'desktop', 'run', 'build'], root, env);
  const versionConfig = join(target, 'restbank-local-version.json');
  await mkdir(target, { recursive: true });
  await writeFile(versionConfig, JSON.stringify({ version }));
  run(
    'npm',
    ['run', 'tauri', '--', 'build', '--bundles', 'nsis', '--config', resolve(versionConfig)],
    join(root, 'desktop'),
    env,
  );
  launchInstaller(
    join(target, 'release/bundle/nsis', `Pomo Restbank_${version}_x64-setup.exe`),
  );
}
