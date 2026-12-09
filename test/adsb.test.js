// -----------------------------------------------------------------------------
// The receiver client: the recorded files of readsb and dump1090-fa, the
// auto-detection of the path, and the failures of a receiver.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANDIDATE_PATHS,
  discover,
  kindOf,
  labelOf,
  parseAircraft,
  positionOf,
  readReceiverPosition,
} from '../src/adsb.js';
import { parseReceiverUrl } from '../src/config.js';
import { URL_BASE, createReceiver, fixture } from './helpers/world.js';

test('readsb: every aircraft of the recorded file, one without position', () => {
  const list = parseAircraft(fixture('readsb/aircraft-2.json'));
  assert.equal(list.length, 5);
  const samu = list.find((entry) => entry.hex === '3800f0');
  assert.equal(samu.callsign, 'SAMU31');
  assert.equal(samu.kind, 'helicopter');
  assert.equal(samu.altitudeFt, 800);
  assert.ok(Math.abs(samu.speedKmh - 90.5 * 1.852) < 0.01);
  assert.deepEqual(samu.position, { latitude: 43.572662, longitude: 1.441171 });
  const ezy = list.find((entry) => entry.hex === '3955a2');
  assert.equal(ezy.position, null);
  assert.equal(ezy.altitudeFt, null);
});

test('dump1090-fa: ground, stale position, old aircraft, TIS-B, Mode S only', () => {
  const list = parseAircraft(fixture('dump1090-fa/aircraft.json'));
  // a81234, heard 130 s ago, is gone.
  assert.equal(list.length, 7);
  const byHex = Object.fromEntries(list.map((entry) => [entry.hex, entry]));
  assert.equal(byHex['39b9e5'].onGround, true);
  assert.equal(byHex['39b9e5'].altitudeFt, 0);
  assert.equal(byHex['3965a5'].squawk, '7700');
  assert.equal(byHex['3965a5'].altitudeFt, 2425);
  // A position 75 s old is not current.
  assert.equal(byHex['3c4dc3'].position, null);
  assert.equal(labelOf(byHex['3c4dc3']), '3C4DC3');
  assert.equal(labelOf(byHex['~2c0d4e']), '2C0D4E');
  assert.notEqual(byHex['39ac41'].position, null, 'an MLAT position counts');
  assert.equal(byHex['440c9a'].position, null);
});

test('the label: callsign, else registration, else address', () => {
  assert.equal(labelOf({ hex: 'abc123', callsign: 'AFR1', registration: 'F-GKXA' }), 'AFR1');
  assert.equal(labelOf({ hex: 'abc123', callsign: null, registration: 'F-GKXA' }), 'F-GKXA');
  assert.equal(labelOf({ hex: 'abc123', callsign: null, registration: null }), 'ABC123');
});

test('the kind, from the emitter category', () => {
  assert.equal(kindOf('A7'), 'helicopter');
  assert.equal(kindOf('A3'), 'airplane');
  assert.equal(kindOf('B1'), 'other');
  assert.equal(kindOf('A0'), 'unknown');
  assert.equal(kindOf(undefined), 'unknown');
});

test('receiver.json: a position, or null when unset or 0/0', () => {
  assert.deepEqual(positionOf(fixture('readsb/receiver.json')), {
    latitude: 43.6045,
    longitude: 1.444,
  });
  assert.deepEqual(positionOf(fixture('dump1090-fa/receiver.json')), {
    latitude: 43.6,
    longitude: 1.44,
  });
  assert.equal(positionOf({ refresh: 1000 }), null);
  assert.equal(positionOf({ lat: 0, lon: 0 }), null);
  assert.equal(positionOf({ lat: 'x', lon: 2 }), null);
  assert.equal(positionOf({ lat: null, lon: 5 }), null);
  assert.equal(positionOf({ lat: true, lon: 2 }), null);
});

for (const [index, path] of CANDIDATE_PATHS.entries()) {
  test(`auto-detection finds ${path}`, async () => {
    const layout = path.replace(/data\/aircraft\.json$/, '');
    const receiver = createReceiver({ layout });
    const found = await discover(receiver.fetch, parseReceiverUrl(URL_BASE));
    assert.equal(found.url, `${URL_BASE}/${path}`);
    // The paths before it were tried, the ones after it were not.
    assert.equal(receiver.requests.length, index + 1);
    assert.deepEqual(await readReceiverPosition(receiver.fetch, found.url, null), {
      latitude: 43.6045,
      longitude: 1.444,
    });
  });
}

test('auto-detection below a sub-path, and from a full address', async () => {
  const receiver = createReceiver({ layout: 'tar1090/' });
  const found = await discover(receiver.fetch, parseReceiverUrl(`${URL_BASE}/tar1090`));
  assert.equal(found.url, `${URL_BASE}/tar1090/data/aircraft.json`);
  const explicit = parseReceiverUrl(`${URL_BASE}/tar1090/data/aircraft.json`);
  assert.equal((await discover(receiver.fetch, explicit)).url, explicit.base);
  await assert.rejects(
    discover(receiver.fetch, parseReceiverUrl(`${URL_BASE}/data/aircraft.json`)),
    { code: 'http' },
  );
});

test('no aircraft.json below the address: notFound, after every path', async () => {
  const receiver = createReceiver({ layout: 'elsewhere/' });
  await assert.rejects(discover(receiver.fetch, parseReceiverUrl(URL_BASE)), {
    code: 'notFound',
  });
  assert.equal(receiver.requests.length, CANDIDATE_PATHS.length);
});

test('a host that does not answer: unreachable at once, without trying every path', async () => {
  const receiver = createReceiver();
  receiver.down = 'network';
  await assert.rejects(discover(receiver.fetch, parseReceiverUrl(URL_BASE)), {
    code: 'unreachable',
    message: '192.0.2.10:8080: ECONNREFUSED',
  });
  assert.equal(receiver.requests.length, 1);
  receiver.down = 'timeout';
  await assert.rejects(discover(receiver.fetch, parseReceiverUrl(URL_BASE)), {
    message: '192.0.2.10:8080: timeout',
  });
});

test('credentials: sent as a Basic header; refused, the error says 401', async () => {
  const header = `Basic ${Buffer.from('pi:secret').toString('base64')}`;
  const receiver = createReceiver({ auth: header });
  await assert.rejects(discover(receiver.fetch, parseReceiverUrl(URL_BASE)), {
    code: 'http',
    message: /HTTP 401/,
  });
  const found = await discover(
    receiver.fetch,
    parseReceiverUrl('http://pi:secret@192.0.2.10:8080'),
  );
  assert.equal(found.url, `${URL_BASE}/data/aircraft.json`);
  assert.doesNotMatch(found.url, /secret/);
});

test('a path refusing the credentials does not stop the search', async () => {
  const receiver = createReceiver({ layout: 'skyaware/' });
  const fetch = receiver.fetch;
  receiver.fetch = async (input, options) =>
    new URL(input).pathname === '/data/aircraft.json'
      ? { status: 403, text: async () => 'Forbidden' }
      : fetch(input, options);
  const found = await discover(receiver.fetch, parseReceiverUrl(URL_BASE));
  assert.equal(found.url, `${URL_BASE}/skyaware/data/aircraft.json`);
});
