import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'rail-api-dev-middleware',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url?.startsWith('/api/geo/reverse')) {
              const { reverseGeocodeServer } = await import('./src/server/geoAdapter.ts');
              const urlObj = new URL(req.url, 'http://localhost');
              const lat = Number(urlObj.searchParams.get('lat'));
              const lng = Number(urlObj.searchParams.get('lng'));
              const serverKey = (
                env.GOOGLE_MAPS_API_KEY ||
                env.VITE_GOOGLE_MAPS_API_KEY ||
                process.env.GOOGLE_MAPS_API_KEY ||
                process.env.VITE_GOOGLE_MAPS_API_KEY ||
                ''
              ).trim();
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(await reverseGeocodeServer(lat, lng, serverKey)));
              return;
            }
            if (!req.url?.startsWith('/api/rail/')) return next();
            const {
              buildRailStatus,
              fetchAuthorizedStations,
              fetchAuthorizedTrains,
              readRailEnvConfig,
            } = await import('./src/server/railAdapter.ts');
            const mergedEnv: NodeJS.ProcessEnv = { ...env };
            for (const [k, v] of Object.entries(process.env)) {
              if (typeof v === 'string' && v.trim() !== '') {
                mergedEnv[k] = v;
              }
            }
            const railConfig = readRailEnvConfig(mergedEnv);
            const urlObj = new URL(req.url, 'http://localhost');
            res.setHeader('Content-Type', 'application/json');

            if (urlObj.pathname === '/api/rail/status') {
              res.end(JSON.stringify(buildRailStatus(railConfig)));
              return;
            }
            if (urlObj.pathname === '/api/rail/stations') {
              const q = urlObj.searchParams.get('q') || '';
              const data = await fetchAuthorizedStations(q, railConfig);
              res.end(JSON.stringify(data));
              return;
            }
            if (urlObj.pathname === '/api/rail/search') {
              const originCode = (urlObj.searchParams.get('origin') || '').slice(0, 10);
              const originName = (urlObj.searchParams.get('originName') || originCode).slice(0, 80);
              const destCode = (urlObj.searchParams.get('dest') || '').slice(0, 10);
              const destName = (urlObj.searchParams.get('destName') || destCode).slice(0, 80);
              const travelDate = (urlObj.searchParams.get('date') || '').slice(0, 10);
              const paxRaw = parseInt(urlObj.searchParams.get('passengers') || '1', 10);
              const passengers = Number.isFinite(paxRaw) ? Math.max(1, Math.min(6, paxRaw)) : 1;
              const allowedClasses = new Set(['all', '1A', '2A', '3A', '3E', 'SL', 'CC', 'EC', '2S', 'FC', 'GN']);
              const allowedQuotas = new Set(['GN', 'TQ', 'LD', 'SS', 'PT', 'HP']);
              const rawClass = urlObj.searchParams.get('class') || 'all';
              const rawQuota = urlObj.searchParams.get('quota') || 'GN';
              const data = await fetchAuthorizedTrains(
                {
                  originCode,
                  originName,
                  destCode,
                  destName,
                  travelDate,
                  passengers,
                  classCode: (allowedClasses.has(rawClass) ? rawClass : 'all') as 'all',
                  quota: (allowedQuotas.has(rawQuota) ? rawQuota : 'GN') as 'GN',
                },
                railConfig
              );
              res.end(JSON.stringify(data));
              return;
            }
            next();
          });
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
