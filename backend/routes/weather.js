const express = require('express');
const path = require('path');
const { XMLParser } = require('fast-xml-parser');

const router = express.Router();
const xmlParser = new XMLParser({ ignoreAttributes: false, trimValues: true });

const CAP_BASE = 'https://www.bmkg.go.id/alerts/nowcast';
const FORECAST_BASE = 'https://api.bmkg.go.id/publik/prakiraan-cuaca';

// [adm4, desa, kecamatan, kotkab, provinsi] — built from Kepmendagri kode wilayah
const WILAYAH = require(path.join(__dirname, '..', 'data', 'wilayah.json'));

router.get('/wilayah', (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  if (q.length < 3) return res.json({ items: [] });

  const results = [];
  for (const row of WILAYAH) {
    const [adm4, desa, kecamatan, kotkab, provinsi] = row;
    if (desa.toLowerCase().includes(q) || kecamatan.toLowerCase().includes(q) ||
        kotkab.toLowerCase().includes(q) || provinsi.toLowerCase().includes(q)) {
      results.push({ adm4, desa, kecamatan, kotkab, provinsi, label: `${desa}, ${kecamatan}, ${kotkab}, ${provinsi}` });
      if (results.length >= 20) break;
    }
  }
  res.json({ items: results });
});

// tiny in-memory cache — BMKG caps at 60 req/min per IP and many users share this server's IP
const cache = new Map();
const CACHE_MS = 60 * 1000;

async function cachedFetch(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.body;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`upstream ${res.status}`);
  const body = await res.text();
  cache.set(url, { at: Date.now(), body });
  return body;
}

function capIdFromLink(link) {
  const match = /([^/]+)_alert\.xml$/.exec(link || '');
  return match ? match[1] : null;
}

function toArray(val) {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

const SEVERITY_RANK = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };

async function fetchSeverity(lang, capId) {
  try {
    const xml = await cachedFetch(`${CAP_BASE}/${lang}/${capId}_alert.xml`);
    const parsed = xmlParser.parse(xml);
    return parsed?.alert?.info?.severity || 'Unknown';
  } catch {
    return 'Unknown';
  }
}

router.get('/nowcast', async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'id';
  try {
    const xml = await cachedFetch(`${CAP_BASE}/${lang}`);
    const parsed = xmlParser.parse(xml);
    const channel = parsed?.rss?.channel;
    const items = toArray(channel?.item).map(item => ({
      title: item.title,
      link: item.link,
      description: item.description,
      author: item.author,
      pubDate: item.pubDate,
      capId: capIdFromLink(item.link),
    })).filter(item => item.capId);

    await Promise.all(items.map(async item => {
      item.severity = await fetchSeverity(lang, item.capId);
    }));
    items.sort((a, b) => (SEVERITY_RANK[a.severity] ?? 4) - (SEVERITY_RANK[b.severity] ?? 4));

    res.json({
      source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)',
      lastBuildDate: channel?.lastBuildDate || null,
      count: items.length,
      items,
    });
  } catch (err) {
    res.status(502).json({ error: 'Gagal mengambil data nowcast BMKG', detail: err.message });
  }
});

function parsePolygon(polygonStr) {
  if (!polygonStr) return [];
  return polygonStr.trim().split(/\s+/).map(pair => {
    const [lat, lon] = pair.split(',').map(Number);
    return [lat, lon];
  }).filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));
}

router.get('/nowcast/:capId', async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'id';
  const { capId } = req.params;
  if (!/^[a-zA-Z0-9_.-]+$/.test(capId)) return res.status(400).json({ error: 'capId invalid' });

  try {
    const xml = await cachedFetch(`${CAP_BASE}/${lang}/${capId}_alert.xml`);
    const parsed = xmlParser.parse(xml);
    const alert = parsed?.alert;
    const info = alert?.info;
    if (!info) throw new Error('struktur CAP tidak dikenali');

    const areas = toArray(info.area).map(area => ({
      areaDesc: area.areaDesc,
      polygons: toArray(area.polygon).map(parsePolygon),
    }));

    res.json({
      source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)',
      capId,
      identifier: alert.identifier,
      sent: alert.sent,
      status: alert.status,
      event: info.event,
      urgency: info.urgency,
      severity: info.severity,
      certainty: info.certainty,
      effective: info.effective,
      expires: info.expires,
      senderName: info.senderName,
      headline: info.headline,
      description: info.description,
      web: info.web,
      instruction: info.instruction || null,
      areas,
    });
  } catch (err) {
    res.status(502).json({ error: 'Gagal mengambil detail CAP BMKG', detail: err.message });
  }
});

router.get('/forecast', async (req, res) => {
  const adm4 = (req.query.adm4 || '').trim();
  if (!/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(adm4)) {
    return res.status(400).json({ error: 'adm4 wajib diisi, format: 31.71.03.1001' });
  }
  try {
    const body = await cachedFetch(`${FORECAST_BASE}?adm4=${encodeURIComponent(adm4)}`);
    const data = JSON.parse(body);
    res.json({ source: 'BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)', ...data });
  } catch (err) {
    res.status(502).json({ error: 'Gagal mengambil data prakiraan cuaca BMKG', detail: err.message });
  }
});

module.exports = router;
