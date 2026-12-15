const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Hash exactly the bytes served to the browser. A district fixture may replace
// both its data and the index without depending on the current production stamp.
function taipeiStatus(overrides = {}) {
  const bytes = key => Object.hasOwn(overrides, key)
    ? Buffer.from(JSON.stringify(overrides[key]))
    : readFileSync(join(__dirname, '..', 'data', key + '.json'));
  const keys = ['index', ...JSON.parse(bytes('index')).cities.map(city => city.name)];
  const files = Object.fromEntries(keys.map(key => [key, createHash('sha256').update(bytes(key)).digest('hex')]));
  const iso = ms => new Date(ms + 8 * 3600000).toISOString().replace('Z', '+08:00');
  return now => ({ ok: true, checked: iso(now), expires: iso(now + 9 * 86400000), files });
}

async function serveTaipeiStatus(scope, overrides = {}) {
  const stamp = taipeiStatus(overrides);
  for (const [name, value] of Object.entries(overrides)) {
    await scope.route('http://localhost/data/' + encodeURIComponent(name) + '.json*',
      route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) }));
  }
  await scope.route('http://localhost/data/index.status.json*', async route => {
    // The URL includes the browser's current minute, including a mocked clock.
    // Querying its frame here can race a navigation to another language.
    const minute = new URL(route.request().url()).searchParams.get('check');
    return route.fulfill({ json: stamp(minute ? Number(minute) * 60000 : Date.now()) });
  });
}

module.exports = { serveTaipeiStatus, taipeiStatus };
