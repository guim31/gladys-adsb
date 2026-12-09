// -----------------------------------------------------------------------------
// The configuration action `check_now` and the scene action `read_aircraft`:
// a success resolves (green in Gladys), a failure throws the multi-language
// message (red in Gladys, logged by a scene).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG_ACTION, SCENE_ACTION } from '../src/actions.js';
import { HOUSE, createReceiver, createWorld } from './helpers/world.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

test('check_now: what the receiver holds, and where the position comes from', async (t) => {
  const w = await world(t);
  const ack = await w.fake.action(CONFIG_ACTION, {});
  assert.equal(ack.success, true);
  assert.equal(
    ack.data.message.fr,
    'Récepteur trouvé (/data/aircraft.json) : 5 avions, dont 4 avec une position. Position : celle du décodeur.',
  );
  assert.deepEqual(Object.keys(ack.data.message), ['en', 'fr', 'de', 'es']);
});

test('check_now: the house as centre, or no position at all', async (t) => {
  const house = await world(t, { receiver: createReceiver({ position: false }) });
  const ack = await house.fake.action(CONFIG_ACTION, {});
  assert.match(ack.data.message.en, /Position: your house in Gladys\.$/);
  const none = await world(t, {
    receiver: createReceiver({ position: false }),
    houses: [{ ...HOUSE, latitude: null, longitude: null }],
  });
  const lost = await none.fake.action(CONFIG_ACTION, {});
  assert.equal(lost.success, true);
  assert.match(lost.data.message.es, /Posición desconocida/);
});

test('check_now fails in red: receiver down, nothing found, no address', async (t) => {
  const w = await world(t);
  w.receiver.down = 'network';
  const down = await w.fake.action(CONFIG_ACTION, {});
  assert.equal(down.success, false);
  assert.match(down.error.fr, /Le récepteur ne répond pas/);
  const elsewhere = await world(t, { receiver: createReceiver({ layout: 'nowhere/' }) });
  const notFound = await elsewhere.fake.action(CONFIG_ACTION, {});
  assert.equal(notFound.success, false);
  assert.match(notFound.error.fr, /Aucun aircraft\.json/);
  const empty = await world(t, { config: { url: '' } });
  const noUrl = await empty.fake.action(CONFIG_ACTION, {});
  assert.equal(noUrl.success, false);
  assert.match(noUrl.error.de, /Gib die Adresse/);
});

test('read_aircraft: the sentence and the outputs', async (t) => {
  const w = await world(t, { config: { max_altitude: '5000', language: 'en' } });
  const ack = await w.fake.sceneAction(SCENE_ACTION, {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    text: '2 aircraft within 10 km. Nearest: SAMU31, 3.5 km away at 800 ft.',
    count: 2,
    nearest: 'SAMU31',
    nearest_distance_km: 3.5,
  });
});

test('read_aircraft: none around, then failures in red', async (t) => {
  const w = await world(t, { config: { radius: '1', max_altitude: '1000', language: 'es' } });
  w.receiver.remove('3800f0');
  w.clock.advance(10000);
  w.receiver.advance(10);
  const none = await w.fake.sceneAction(SCENE_ACTION, {});
  assert.deepEqual(none.data.outputs, {
    text: 'Ningún avión a menos de 1 km. Ningún avión con posición.',
    count: 0,
    nearest: '',
  });
  w.receiver.down = 503;
  w.clock.advance(10000);
  const down = await w.fake.sceneAction(SCENE_ACTION, {});
  assert.equal(down.success, false);
  assert.match(down.error.es, /HTTP 503/);
  const lost = await world(t, {
    receiver: createReceiver({ position: false }),
    houses: [],
  });
  const noPosition = await lost.fake.sceneAction(SCENE_ACTION, {});
  assert.equal(noPosition.success, false);
  assert.match(noPosition.error.fr, /Position inconnue/);
});

test('read_aircraft reads the receiver again only when the last read is old', async (t) => {
  const w = await world(t);
  const before = w.receiver.requests.length;
  await w.fake.sceneAction(SCENE_ACTION, {});
  assert.equal(w.receiver.requests.length, before);
  w.clock.advance(10000);
  await w.fake.sceneAction(SCENE_ACTION, {});
  assert.equal(w.receiver.requests.length, before + 1);
});
