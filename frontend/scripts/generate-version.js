import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Generate deterministic timestamped build ID
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const dateStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const version = '2.4.0';
const buildId = `CCS-${dateStr}`;
const cacheKey = `campus-cafe-pwa-v${version}-${dateStr}`;

const versionData = {
  version,
  buildId,
  builtAt: now.toISOString(),
  cacheKey,
};

// 1. Write public/version.json
const publicVersionPath = path.join(rootDir, 'public', 'version.json');
fs.writeFileSync(publicVersionPath, JSON.stringify(versionData, null, 2), 'utf-8');
console.log(`[Version Generator] Generated ${publicVersionPath} (${buildId})`);

// 2. Write src/version.json
const srcVersionPath = path.join(rootDir, 'src', 'version.json');
fs.writeFileSync(srcVersionPath, JSON.stringify(versionData, null, 2), 'utf-8');
console.log(`[Version Generator] Generated ${srcVersionPath}`);

// 3. Update public/sw.js CACHE_NAME
const swPath = path.join(rootDir, 'public', 'sw.js');
if (fs.existsSync(swPath)) {
  let swContent = fs.readFileSync(swPath, 'utf-8');
  swContent = swContent.replace(/const CACHE_NAME = '.*?';/, `const CACHE_NAME = '${cacheKey}';`);
  fs.writeFileSync(swPath, swContent, 'utf-8');
  console.log(`[Version Generator] Updated ${swPath} CACHE_NAME to ${cacheKey}`);
}
