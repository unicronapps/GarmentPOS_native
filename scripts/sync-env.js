const fs = require('fs');
const path = require('path');

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) {
    return vars;
  }
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed
      .slice(eqIndex + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
    if (key) {
      vars[key] = val;
    }
  }
  return vars;
}

function syncEnv(rootDir = path.resolve(__dirname, '..')) {
  const envName = process.env.APP_ENV || 'dev';
  const envFile = path.resolve(rootDir, '.env', `.env.${envName}`);
  const fallbackEnvFile = path.resolve(rootDir, '.env', '.env.dev');
  const sourceFile = fs.existsSync(envFile) ? envFile : fallbackEnvFile;

  const vars = parseEnvFile(sourceFile);
  const apiUrl = vars.API_URL || '';
  const storeId = vars.STORE_ID || '';
  const staffId = vars.STAFF_ID || '';

  const escapeSingleQuoted = val =>
    `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

  const targetFile = path.resolve(rootDir, 'src', 'config', 'env.generated.ts');
  const content = [
    '// Auto-generated from .env/.env.dev by scripts/sync-env.js',
    'export const ENV = {',
    `  API_URL: ${escapeSingleQuoted(apiUrl)},`,
    `  STORE_ID: ${escapeSingleQuoted(storeId)},`,
    `  STAFF_ID: ${escapeSingleQuoted(staffId)},`,
    '} as const;',
    '',
  ].join('\n');

  const existing = fs.existsSync(targetFile)
    ? fs.readFileSync(targetFile, 'utf8')
    : '';
  if (existing !== content) {
    fs.writeFileSync(targetFile, content, 'utf8');
  }

  return { apiUrl, storeId, sourceFile, targetFile };
}

if (require.main === module) {
  const result = syncEnv();
  console.log(
    `Synced env from ${path.basename(result.sourceFile)} -> ${path.relative(
      process.cwd(),
      result.targetFile,
    )}`,
  );
}

module.exports = syncEnv;
