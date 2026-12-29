// New Taipei City EPB, Government Open Data License 1.0 (https://data.gov.tw/dataset/122972).
// On demand only. Never forward the visitor's URL, headers, stop, or coordinates.
const feed = 'https://data.ntpc.gov.tw/api/datasets/28ab4122-60e1-4065-98e5-abccb69aaca6/csv/file';
const path = '/api/ntpc-gps';
const ttl = 180;
const maxAge = 300000;

function parseCSV(text) {
  const lines = [];
  let fields = [], value = '', quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !value) quoted = true;
    else if (c === ',' || c === '\n' || c === undefined) {
      fields.push(value.trim());
      value = '';
      if (c !== ',') {
        if (fields.length > 1 || fields[0]) lines.push(fields);
        fields = [];
      }
    } else value += c;
  }
  if (quoted) throw Error('Truncated CSV');
  const headers = lines.shift();
  const columns = ['lineid', 'car', 'time', 'location', 'longitude', 'latitude', 'cityname'];
  if (!headers || !columns.every(k => headers.includes(k)) || new Set(headers).size !== headers.length) throw Error('Invalid header');
  const indexes = columns.map(k => headers.indexOf(k));
  return lines.map(line => {
    if (line.length !== headers.length) throw Error('Invalid record');
    const [lineid, car, raw, location, x, y, cityname] = indexes.map(i => line[i]);
    return { lineid, car, time: raw.replaceAll('/', '-').replace(' ', 'T'),
      location, longitude: Number(x), latitude: Number(y), cityname };
  });
}

function clean(batch, now) {
  const checked = Date.parse(batch.checked);
  if (!(checked <= now && now - checked < maxAge)) throw Error('Expired batch');
  const data = [];
  let lastReport = batch.lastReport || '';
  for (const row of batch.data) {
    const { lineid, car, time, longitude, latitude, cityname } = row;
    if (!/^\d{6}$/.test(lineid) || !car || !cityname.endsWith('區') ||
        !(longitude > 120.9 && longitude < 122.1 && latitude > 24.5 && latitude < 25.5)) continue;
    const at = Date.parse(time + '+08:00');
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(time) || !Number.isFinite(at) || at > checked ||
        new Date(at + 28800000).toISOString().slice(0, 19) !== time) continue;
    if (time > lastReport) lastReport = time;
    if (now - at < maxAge) data.push(row);
  }
  if (batch.data.length && !lastReport) throw Error('Invalid reports');
  return { ok: true, checked: batch.checked, data, lastReport: lastReport || null };
}

async function readFleet(key) {
  const hit = await caches.default.match(key);
  if (hit) return hit.json();
  const response = await fetch(feed, {
    redirect: 'error', signal: AbortSignal.timeout(9000),
    headers: { Accept: 'text/csv', 'User-Agent': 'TaipeiTrashCountdown/1.0 (+https://tpe-trash-countdown.sectools.tw/)' }
  });
  if (response.status !== 200 || !/^text\/csv\b/i.test(response.headers.get('content-type')) ||
      Number(response.headers.get('content-length')) > 2000000) throw Error('Unavailable');
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 2000000) throw Error('Unexpected size');
  const rows = parseCSV(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const now = Date.now();
  const snapshot = clean({checked: new Date(now).toISOString(), data: rows}, now);
  await caches.default.put(key, Response.json(snapshot, {headers: {'Cache-Control': 'public, max-age=' + ttl}}));
  return snapshot;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' };
    if (url.pathname !== path || url.search) return new Response(null, {status: 404, headers});
    if (request.method !== 'GET') return new Response(null, {status: 405, headers: {...headers, Allow: 'GET'}});
    try {
      const snapshot = await readFleet(url.origin + path + '?edge=v1');
      // Age is measured from the vehicle, even on an edge cache hit.
      return Response.json(clean(snapshot, Date.now()), {headers});
    } catch {
      return Response.json({ok: false, data: []}, {status: 503, headers});
    }
  }
};
