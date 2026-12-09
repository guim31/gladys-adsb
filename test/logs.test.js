// -----------------------------------------------------------------------------
// What the integration writes to `docker logs`: at info, only the lifecycle
// (the start, the receiver found, lost and back, a user action), never one
// line per read or per aircraft; a failure that repeats is logged once, plus
// one line when it is over. Never the coordinates, never the credentials.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RYR, captureLogs, createAll, createReceiver, createWorld, tick } from './helpers/world.js';

const strip = (line) => line.text.replace(/^\[[^\]]+\] /, '');

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

test('the start is two info lines: the settings, then the receiver found', async (t) => {
  const lines = captureLogs(t, 'info');
  await world(t, { config: { max_altitude: '5000', watchlist: 'SAMU*' } });
  assert.deepEqual(lines.map(strip), [
    '[INFO] [adsb] Started: alert radius 10 km below 5000 ft, read every 10 s, 1 watched aircraft',
    '[INFO] [adsb] Receiver found: /data/aircraft.json',
  ]);
});

test('reads, states and scene events write nothing at info', async (t) => {
  const w = await world(t);
  await createAll(w);
  const lines = captureLogs(t, 'info');
  for (let i = 0; i < 4; i += 1) {
    w.receiver.move(RYR, 4 - i, 0);
    await tick(w);
  }
  assert.equal(w.fake.sceneEvents.length, 1);
  assert.deepEqual(lines, []);
});

test('LOG_LEVEL=debug shows the reads, never the coordinates', async (t) => {
  const lines = captureLogs(t, 'debug');
  const w = await world(t);
  w.receiver.move(RYR, 1, 1);
  await tick(w);
  assert.ok(lines.some((line) => /Read: 5 aircraft, 4 with position/.test(line.text)));
  assert.ok(lines.some((line) => /aircraft_entered: RYR4ZX, 1\.4 km away/.test(line.text)));
  const all = lines.map((line) => line.text).join('\n');
  for (const value of ['43.6045', '1.444', '43.60', '1.44']) {
    assert.ok(!all.includes(value), value);
  }
});

test('the receiver down at every read: one warning, then one line when it is back', async (t) => {
  const w = await world(t);
  const lines = captureLogs(t, 'info');
  w.receiver.down = 'network';
  for (let i = 0; i < 3; i += 1) {
    await tick(w);
  }
  w.receiver.down = false;
  await tick(w);
  assert.deepEqual(lines.map(strip), [
    '[WARN] [adsb] Receiver unreachable: 192.0.2.10:8080: ECONNREFUSED',
    '[INFO] [adsb] The receiver answers again',
  ]);
});

test('credentials never reach the logs', async (t) => {
  const header = `Basic ${Buffer.from('pi:hunter2').toString('base64')}`;
  const lines = captureLogs(t, 'debug');
  const w = await world(t, {
    receiver: createReceiver({ auth: header }),
    config: { url: 'http://pi:hunter2@192.0.2.10:8080' },
  });
  await w.fake.action('check_now', {});
  await w.fake.configUpdated({ url: 'http://pi:wrong@192.0.2.10:8080' });
  const all = lines.map((line) => line.text).join('\n');
  assert.match(all, /Receiver found/);
  assert.match(all, /HTTP 401/);
  assert.doesNotMatch(all, /hunter2|wrong|cGk6/);
});

test('states refused: one warning, then one line at recovery', async (t) => {
  const w = await world(t);
  await createAll(w);
  const lines = captureLogs(t, 'info');
  const publish = t.mock.method(w.gladys, 'publishChangedStates', async () => {
    throw new Error('Gladys unreachable');
  });
  for (let i = 0; i < 3; i += 1) {
    await tick(w);
  }
  assert.ok(publish.mock.callCount() >= 3);
  assert.deepEqual(lines.map(strip), [
    '[WARN] [adsb] Publishing the states failed: Gladys unreachable',
  ]);
  publish.mock.restore();
  await tick(w);
  assert.match(lines.at(-1).text, /\[INFO\].*Publishing the states works again/);
});
