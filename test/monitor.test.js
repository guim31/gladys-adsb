// -----------------------------------------------------------------------------
// The monitor against the fake receiver and the SDK's fake Gladys: states of
// the two devices, scene triggers, position, failures of the receiver.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIGGERS } from '../src/monitor.js';
import {
  AFR,
  DLH,
  HOUSE,
  RYR,
  SAMU,
  createAll,
  createReceiver,
  createWorld,
  featureId,
  last,
  settle,
  tick,
} from './helpers/world.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const keysOf = (w) => w.fake.sceneEvents.map((event) => `${event.key}:${event.data.hex}`);

test('the two devices, published with should_poll false', async (t) => {
  const w = await world(t);
  assert.deepEqual(
    w.fake.discoveredDevices.map((device) => [device.name, device.should_poll]),
    [
      ['Récepteur ADS-B', false],
      ['Avions à proximité', false],
    ],
  );
});

test('states after creation: receiver counters, nearby aircraft, message rate at the second read', async (t) => {
  const w = await world(t);
  await createAll(w);
  assert.equal(last(w, 'aircraft'), 5);
  assert.equal(last(w, 'positioned'), 4);
  assert.equal(last(w, 'max_range'), 43);
  assert.equal(last(w, 'in_radius'), 3);
  assert.equal(last(w, 'nearest_distance'), 3.1);
  assert.equal(last(w, 'nearest_altitude'), 35000);
  assert.equal(last(w, 'nearest_callsign'), 'DLH9TK');
  assert.equal(last(w, 'message_rate'), undefined, 'one read gives no rate');
  await tick(w);
  assert.equal(last(w, 'message_rate'), 26);
});

test('the altitude ceiling leaves the airliner out of the nearby aircraft', async (t) => {
  const w = await world(t, { config: { max_altitude: '5000' } });
  await createAll(w);
  assert.equal(last(w, 'in_radius'), 2);
  assert.equal(last(w, 'nearest_callsign'), 'SAMU31');
  assert.equal(last(w, 'nearest_altitude'), 800);
  // The receiver counts every aircraft, whatever the ceiling.
  assert.equal(last(w, 'aircraft'), 5);
});

test('only the changes are published', async (t) => {
  const w = await world(t);
  await createAll(w);
  await tick(w);
  const before = w.fake.states.length;
  await tick(w);
  // Same aircraft, same positions, same rate: nothing new.
  assert.equal(w.fake.states.length, before);
  w.receiver.move(AFR, 0.5, 0);
  await tick(w);
  assert.deepEqual(
    w.fake.states.slice(before).map((state) => state.device_feature_external_id.split(':').pop()),
    ['nearest_distance', 'nearest_callsign', 'nearest_altitude'],
  );
});

test('no aircraft nearby: "Aucun", the distance is left as it was', async (t) => {
  const receiver = createReceiver();
  const w = await world(t, { receiver, config: { max_altitude: '1000' } });
  await createAll(w);
  assert.equal(last(w, 'nearest_callsign'), 'SAMU31');
  receiver.remove(SAMU);
  await tick(w);
  assert.equal(last(w, 'in_radius'), 0);
  assert.equal(last(w, 'nearest_callsign'), 'Aucun');
});

test('an aircraft entering the radius fires once per pass; the first read fires nothing', async (t) => {
  const w = await world(t);
  await createAll(w);
  assert.deepEqual(w.fake.sceneEvents, [], 'aircraft already there are not news');
  w.receiver.move(RYR, 2, 2);
  await tick(w);
  assert.deepEqual(keysOf(w), [`${TRIGGERS.ENTERED}:4CA123`]);
  const [event] = w.fake.sceneEvents;
  assert.equal(event.data.label, 'RYR4ZX');
  assert.equal(event.data.kind, 'airplane');
  assert.equal(event.data.altitude_ft, 12000);
  assert.equal(event.data.distance_km, 2.8);
  assert.equal(event.data.watched, false);
  assert.equal(event.data.summary, 'RYR4ZX, à 2,8 km et 12\u202f000 ft');
  // Still inside, then out for less than the grace: no new event.
  await tick(w);
  w.receiver.move(RYR, 20, 20);
  await tick(w, 60);
  w.receiver.move(RYR, 2, 2);
  await tick(w);
  assert.equal(w.fake.sceneEvents.length, 1);
  // Out for more than two minutes: a new pass.
  w.receiver.move(RYR, 20, 20);
  for (let i = 0; i < 3; i += 1) {
    await tick(w, 60);
  }
  w.receiver.move(RYR, 2, 2);
  await tick(w);
  assert.equal(w.fake.sceneEvents.length, 2);
});

test('above the ceiling, an aircraft over the house fires nothing', async (t) => {
  const w = await world(t, { config: { max_altitude: '10000' } });
  w.receiver.move(RYR, 1, 1);
  await tick(w);
  assert.deepEqual(w.fake.sceneEvents, []);
  w.receiver.aircraft(RYR).alt_baro = 8000;
  await tick(w);
  assert.deepEqual(keysOf(w), [`${TRIGGERS.ENTERED}:4CA123`]);
});

test('the watch list: heard at any distance, once per appearance, by callsign prefix', async (t) => {
  const w = await world(t, { config: { watchlist: 'ryr*, f-gabc' } });
  // RYR4ZX was there at the start: not news.
  assert.deepEqual(w.fake.sceneEvents, []);
  w.receiver.add(RYR, { hex: '4ca999', flight: 'RYR77    ', eastKm: 100, northKm: 0 });
  await tick(w);
  assert.deepEqual(keysOf(w), [`${TRIGGERS.WATCHED}:4CA999`]);
  assert.equal(w.fake.sceneEvents[0].data.entry, 'RYR*');
  assert.equal(w.fake.sceneEvents[0].data.distance_km, 100);
  // Lost for five minutes, back: the same appearance.
  w.receiver.remove('4ca999');
  await tick(w, 300);
  w.receiver.add(RYR, { hex: '4ca999', flight: 'RYR77', eastKm: 90, northKm: 0 });
  await tick(w);
  assert.equal(w.fake.sceneEvents.length, 1);
  // A registration, without position: fires too.
  const entry = w.receiver.add('3955a2', { hex: '391111' });
  entry.r = 'F-GABC';
  delete entry.flight;
  await tick(w);
  assert.deepEqual(keysOf(w).at(-1), `${TRIGGERS.WATCHED}:391111`);
  assert.equal(w.fake.sceneEvents.at(-1).data.distance_km, null);
  assert.equal(w.fake.sceneEvents.at(-1).data.summary, 'F-GABC, sans position');
});

test('a watched aircraft entering the radius fires both triggers', async (t) => {
  const w = await world(t, { config: { watchlist: '4CA555' } });
  w.receiver.add(RYR, { hex: '4ca555', eastKm: 1, northKm: 0 });
  await tick(w);
  assert.deepEqual(keysOf(w).sort(), [`${TRIGGERS.ENTERED}:4CA555`, `${TRIGGERS.WATCHED}:4CA555`]);
  const entered = w.fake.sceneEvents.find((event) => event.key === TRIGGERS.ENTERED);
  assert.equal(entered.data.watched, true);
});

test('a new configuration fires nothing for the aircraft already inside', async (t) => {
  const w = await world(t, { config: { radius: '1' } });
  await w.fake.configUpdated({ url: 'http://192.0.2.10:8080', radius: '5' });
  await settle();
  assert.deepEqual(w.fake.sceneEvents, []);
  assert.equal(w.monitor.snapshot.inRadius.length, 3);
});

test('without receiver.json position, the house of Gladys is the centre', async (t) => {
  const receiver = createReceiver({ position: false });
  const w = await world(t, { receiver });
  await createAll(w);
  assert.equal(w.monitor.snapshot.position.source, 'house');
  assert.equal(last(w, 'in_radius'), 3);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
});

test('no position at all: counters only, said in the status', async (t) => {
  const receiver = createReceiver({ position: false });
  const w = await world(t, { receiver, houses: [{ ...HOUSE, latitude: null, longitude: null }] });
  await createAll(w);
  assert.equal(last(w, 'aircraft'), 5);
  assert.equal(last(w, 'in_radius'), undefined);
  assert.equal(last(w, 'max_range'), undefined);
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.match(w.fake.connectionStatus.message.fr, /Position inconnue/);
});

test('no address: not connected, the status asks for one', async (t) => {
  const w = await world(t, { config: { url: '' } });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.en, /Enter the address/);
  assert.deepEqual(w.receiver.requests, []);
});

test('the receiver down: not connected, states kept; back: everything resumes', async (t) => {
  const w = await world(t);
  await createAll(w);
  const before = w.fake.states.length;
  w.receiver.down = 'network';
  await tick(w);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.de, /Empfänger antwortet nicht/);
  assert.equal(w.fake.states.length, before);
  w.receiver.down = false;
  w.receiver.move(AFR, 0.2, 0);
  await tick(w);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
  assert.equal(last(w, 'nearest_callsign'), 'AFR61AB');
});

test('the decoder moved: the path is searched again', async (t) => {
  const w = await world(t);
  assert.equal(w.monitor.aircraftUrl, 'http://192.0.2.10:8080/data/aircraft.json');
  w.receiver.down = 404;
  await tick(w);
  assert.equal(w.monitor.aircraftUrl, null);
  assert.match(w.fake.connectionStatus.message.en, /HTTP 404/);
  w.receiver.down = false;
  await tick(w);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
});

test('a frozen aircraft.json: after a minute, the decoder is said stopped', async (t) => {
  const w = await world(t);
  w.receiver.frozen = true;
  await tick(w, 30);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
  await tick(w, 30);
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.fr, /ne changent plus/);
  w.receiver.frozen = false;
  await tick(w);
  assert.deepEqual(w.fake.connectionStatus, { connected: true });
});

test('a device created later gets every state at once; the widget is refreshed', async (t) => {
  const w = await world(t);
  await tick(w);
  const refreshes = w.fake.widgetRefreshes.length;
  w.clock.advance(20000);
  const [receiverDevice] = w.fake.discoveredDevices;
  await w.fake.deviceCreated(receiverDevice);
  assert.equal(w.fake.lastState(featureId(w, 'aircraft')), 5);
  assert.equal(w.fake.lastState(featureId(w, 'message_rate')), 26);
  assert.equal(w.fake.lastState(featureId(w, 'in_radius')), undefined, 'nearby not created');
  assert.ok(w.fake.widgetRefreshes.length > refreshes);
});

test('the language of the configuration names the features', async (t) => {
  const w = await world(t, { config: { language: 'es' } });
  assert.equal(w.fake.discoveredDevices[1].features[3].name, 'Avión más cercano');
  await w.fake.configUpdated({ url: 'http://192.0.2.10:8080', language: 'de' });
  assert.equal(w.fake.discoveredDevices[1].features[3].name, 'Nächstes Flugzeug');
});

test('the receiver read with the clock of the monitor: no read of Date.now in the logic', async (t) => {
  const w = await world(t);
  assert.equal(w.monitor.snapshot.readAt, w.clock.now());
  await tick(w, 5);
  assert.equal(w.monitor.snapshot.readAt, w.clock.now());
});

test('a burst of aircraft fires ten events at most per read', async (t) => {
  const w = await world(t, { config: { radius: '50' } });
  for (let i = 0; i < 15; i += 1) {
    w.receiver.add(DLH, { hex: `3c70${String(i).padStart(2, '0')}`, eastKm: 1 + i, northKm: 0 });
  }
  await tick(w);
  assert.equal(w.fake.sceneEvents.length, 10);
});

test('receiver.json down at the first read: tried again two minutes later, not in an hour', async (t) => {
  const receiver = createReceiver();
  const fetch = receiver.fetch;
  let failing = true;
  receiver.fetch = async (input, options) => {
    if (failing && String(input).endsWith('receiver.json')) {
      throw new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } });
    }
    return fetch(input, options);
  };
  const w = await world(t, { receiver, houses: [] });
  assert.equal(w.monitor.snapshot.position, null);
  failing = false;
  await tick(w, 60);
  assert.equal(w.monitor.snapshot.position, null);
  await tick(w, 70);
  assert.equal(w.monitor.snapshot.position.source, 'receiver');
});
