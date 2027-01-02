import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function scanBundleContent(source) {
  const jsxDevCount = source.split('jsxDEV').length - 1;
  const appletPathCount = source.split('/app/applet').length - 1;
  return { jsxDevCount, appletPathCount };
}

export function verifyDistBundles(distDir = path.resolve(process.cwd(), 'dist')) {
  const assetsDir = path.join(distDir, 'assets');
  if (!fs.existsSync(assetsDir)) {
    throw new Error(`Build output missing assets directory: ${assetsDir}`);
  }
  const jsFiles = fs.readdirSync(assetsDir).filter((name) => name.endsWith('.js'));
  if (jsFiles.length === 0) {
    throw new Error(`No JS bundles found in ${assetsDir}`);
  }

  let totalJsxDev = 0;
  let totalAppletPaths = 0;
  const details = [];

  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(assetsDir, file), 'utf8');
    const counts = scanBundleContent(content);
    totalJsxDev += counts.jsxDevCount;
    totalAppletPaths += counts.appletPathCount;
    details.push({ file, ...counts });
  }

  return { totalJsxDev, totalAppletPaths, details };
}

function main() {
  const viteBin = path.resolve(process.cwd(), 'node_modules/vite/bin/vite.js');
  execFileSync(process.execPath, [viteBin, 'build'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
  });

  const report = verifyDistBundles();
  for (const item of report.details) {
    console.log(
      `[build-check] ${item.file}: jsxDEV=${item.jsxDevCount}, /app/applet=${item.appletPathCount}`
    );
  }
  if (report.totalJsxDev > 0 || report.totalAppletPaths > 0) {
    console.error(
      `[build-check] FAILED: found forbidden dev artifacts (jsxDEV=${report.totalJsxDev}, /app/applet=${report.totalAppletPaths})`
    );
    process.exit(1);
  }
  console.log('[build-check] PASSED: 0 jsxDEV, 0 /app/applet.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
