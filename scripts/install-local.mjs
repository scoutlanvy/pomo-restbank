import { spawnSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { developmentVersion } from './dev-version.mjs';
import { releasePaths } from './release-paths.mjs';
import { releaseVersion } from './release-version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmCli =
  process.env.npm_execpath ??
  join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter(arg => arg.startsWith('--')));
const positionalArgs = rawArgs.filter(arg => !arg.startsWith('--'));
const skipBuild = flags.has('--skip-build');
const fastBuild = flags.has('--fast');
const noLaunch = flags.has('--no-launch');
const explicitOutput = positionalArgs[0];

function run(program, args, cwd = root, env = process.env) {
  const result =
    program === 'npm'
      ? spawnSync(process.execPath, [npmCli, ...args], { cwd, env, stdio: 'inherit' })
      : spawnSync(program, args, { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

async function fileExists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function launchInstaller(installerPath) {
  if (noLaunch) {
    console.log(`Installer ready (launch skipped): ${installerPath}`);
    return;
  }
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
  // No release tag on HEAD: fall back to a local NSIS build.
}

if (release && !fastBuild) {
  const { tag, version } = release;
  const { output } = releasePaths(root, tag, explicitOutput, process.env.CARGO_TARGET_DIR);
  const installerPath = join(output, `Pomo-Restbank-${version}-setup.exe`);

  if (skipBuild) {
    if (!(await fileExists(installerPath))) {
      throw new Error(
        `Installer not found: ${installerPath}. Run "npm run release" or "npm run install:local" first.`,
      );
    }
    launchInstaller(installerPath);
  } else {
    const build = spawnSync(
      process.execPath,
      [join(root, 'scripts/build.mjs'), ...(explicitOutput ? [explicitOutput] : [])],
      { cwd: root, stdio: 'inherit' },
    );
    if (build.error) throw build.error;
    if (build.status !== 0) process.exit(build.status ?? 1);
    launchInstaller(installerPath);
  }
} else {
  const baseConfig = JSON.parse(
    await readFile(join(root, 'desktop/src-tauri/tauri.conf.json'), 'utf8'),
  );
  const version = release ? release.version : developmentVersion(root, baseConfig.version);
  const profile = fastBuild ? 'fast' : 'release';
  const { target } = releasePaths(root, 'local', undefined, process.env.CARGO_TARGET_DIR);
  const installerPath = join(
    target,
    profile,
    'bundle/nsis',
    `Pomo Restbank_${version}_x64-setup.exe`,
  );

  if (skipBuild) {
    const fallbackFastPath = join(
      target,
      'fast',
      'bundle/nsis',
      `Pomo Restbank_${version}_x64-setup.exe`,
    );
    const resolvedPath = (await fileExists(installerPath))
      ? installerPath
      : (await fileExists(fallbackFastPath))
        ? fallbackFastPath
        : null;

    if (!resolvedPath) {
      throw new Error(
        `Local installer not found for version ${version}. Run "npm run install:local:fast" or "npm run install:local" first.`,
      );
    }
    launchInstaller(resolvedPath);
  } else {
    const env = { ...process.env, CARGO_TARGET_DIR: target };
    console.log(`Local install build version: ${version} (profile: ${profile})`);
    console.log(`Reusable build cache: ${target}`);

    const versionConfig = join(target, 'restbank-local-version.json');
    await mkdir(target, { recursive: true });
    await writeFile(versionConfig, JSON.stringify({ version }));

    const tauriArgs = [
      'run',
      'tauri',
      '--',
      'build',
      '--bundles',
      'nsis',
      '--config',
      resolve(versionConfig),
      ...(fastBuild ? ['--', '--profile', 'fast'] : []),
    ];
    run('npm', tauriArgs, join(root, 'desktop'), env);
    launchInstaller(installerPath);
  }
}
