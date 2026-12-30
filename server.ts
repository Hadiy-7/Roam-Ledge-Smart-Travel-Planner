import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import {
  buildRailStatus,
  fetchAuthorizedStations,
  fetchAuthorizedTrains,
} from './src/server/railAdapter.ts';
import { reverseGeocodeServer } from './src/server/geoAdapter.ts';
import type { RailClassCode, RailQuotaCode } from './src/types/rail.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(process.cwd(), 'dist');

app.get('/api/geo/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const data = await reverseGeocodeServer(lat, lng);
  res.json(data);
});

app.get('/api/rail/status', (_req, res) => {
  res.json(buildRailStatus());
});

app.get('/api/rail/stations', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const data = await fetchAuthorizedStations(q);
  res.json(data);
});

const ALLOWED_CLASSES = new Set<string>(['all', '1A', '2A', '3A', '3E', 'SL', 'CC', 'EC', '2S', 'FC', 'GN']);
const ALLOWED_QUOTAS = new Set<string>(['GN', 'TQ', 'LD', 'SS', 'PT', 'HP']);

app.get('/api/rail/search', async (req, res) => {
  const originCode = typeof req.query.origin === 'string' ? req.query.origin.slice(0, 10) : '';
  const originName = (typeof req.query.originName === 'string' ? req.query.originName : originCode).slice(0, 80);
  const destCode = typeof req.query.dest === 'string' ? req.query.dest.slice(0, 10) : '';
  const destName = (typeof req.query.destName === 'string' ? req.query.destName : destCode).slice(0, 80);
  const travelDate = typeof req.query.date === 'string' ? req.query.date.slice(0, 10) : '';
  const passengersRaw = typeof req.query.passengers === 'string' ? parseInt(req.query.passengers, 10) : 1;
  const passengers = Number.isFinite(passengersRaw) ? Math.max(1, Math.min(6, passengersRaw)) : 1;
  const rawClass = typeof req.query.class === 'string' ? req.query.class : 'all';
  const classCode = (ALLOWED_CLASSES.has(rawClass) ? rawClass : 'all') as RailClassCode | 'all';
  const rawQuota = typeof req.query.quota === 'string' ? req.query.quota : 'GN';
  const quota = (ALLOWED_QUOTA_CHECK(rawQuota)) as RailQuotaCode;

  const data = await fetchAuthorizedTrains({
    originCode,
    originName,
    destCode,
    destName,
    travelDate,
    passengers,
    classCode,
    quota,
  });
  res.json(data);
});

function ALLOWED_QUOTA_CHECK(val: string): RailQuotaCode {
  return (ALLOWED_QUOTAS.has(val) ? val : 'GN') as RailQuotaCode;
}

app.use(express.static(distDir));
app.use((_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RoamLedger server listening on http://localhost:${PORT}`);
});
