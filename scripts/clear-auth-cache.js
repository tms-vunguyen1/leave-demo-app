#!/usr/bin/env node
/**
 * Clear cached Playwright storageState per role (npm run auth:clear-cache [-- role ...]).
 * Reads the cache directory from AUTH_SESSION_CACHE_DIR or project.config.yaml → auth.sessionCacheDir.
 */
const fs = require('fs');
const path = require('path');

const dotenv = require('dotenv');
const { parse } = require('yaml');

dotenv.config();

const DEFAULT_CACHE_DIR = path.join('output', 'auth-storage');
const ROLE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function resolveCacheDir() {
  if (process.env.AUTH_SESSION_CACHE_DIR) return process.env.AUTH_SESSION_CACHE_DIR;

  const configPath = path.resolve(process.cwd(), 'project.config.yaml');
  if (!fs.existsSync(configPath)) return DEFAULT_CACHE_DIR;

  try {
    const config = parse(fs.readFileSync(configPath, 'utf8')) || {};
    return (config.auth && config.auth.sessionCacheDir) || DEFAULT_CACHE_DIR;
  } catch {
    return DEFAULT_CACHE_DIR;
  }
}

function main() {
  const roles = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
  const invalid = roles.filter((role) => !ROLE_KEY_PATTERN.test(role));
  if (invalid.length > 0) {
    console.error(`Invalid role key(s): ${invalid.join(', ')} — must match auth.roles in project.config.yaml.`);
    process.exitCode = 1;
    return;
  }

  const cacheDir = path.resolve(process.cwd(), resolveCacheDir());
  if (!fs.existsSync(cacheDir)) {
    console.log(`No cached role sessions (${path.relative(process.cwd(), cacheDir) || cacheDir} does not exist).`);
    return;
  }

  const files =
    roles.length > 0
      ? // `<role>@<account env>.json` per account, plus the pre-multi-account `<role>.json`.
        fs
          .readdirSync(cacheDir)
          .filter((f) =>
            roles.some((role) => f === `${role}.json` || (f.startsWith(`${role}@`) && f.endsWith('.json')))
          )
      : // `.tmp` files are leftovers of an interrupted write.
        fs.readdirSync(cacheDir).filter((f) => f.endsWith('.json') || f.endsWith('.tmp'));

  let removed = 0;
  for (const file of files) {
    const target = path.join(cacheDir, file);
    if (!fs.existsSync(target)) continue;
    fs.rmSync(target);
    removed += 1;
    console.log(`removed ${path.relative(process.cwd(), target)}`);
  }

  console.log(removed > 0 ? `Cleared ${removed} cached role session(s).` : 'No cached role sessions to clear.');
}

main();
