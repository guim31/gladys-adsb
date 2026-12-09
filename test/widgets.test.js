// -----------------------------------------------------------------------------
// The `aircraft` widget: valid content for the core in every state, the
// settings, and the emergency badge.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { WIDGET_KEY } from '../src/monitor.js';
import { createReceiver, createWorld } from './helpers/world.js';

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

async function content(w, request = {}) {
  const ack = await w.fake.widgetGet(WIDGET_KEY, { language: 'fr', settings: {}, ...request });
  assert.equal(ack.success, true);
  const value = ack.data.content;
  assert.deepEqual(validateWidgetContent(value), []);
  return value;
}

test('the aircraft in the radius, nearest first, and the receiver line', async (t) => {
  const w = await world(t);
  const { ttl_seconds: ttl, components } = await content(w);
  assert.equal(ttl, 10);
  assert.deepEqual(
    components.map((component) => component.type),
    ['text', 'card-list', 'text'],
  );
  assert.equal(components[0].text, '3 avions à moins de 10 km');
  assert.deepEqual(
    components[1].items.map((item) => item.title),
    ['DLH9TK', 'SAMU31', 'AFR61AB'],
  );
  assert.equal(components[1].items[1].badge.text, 'Hélico');
  assert.equal(components[2].text, 'Récepteur : 5 avions');
});

test('settings: every nearby aircraft, no receiver line', async (t) => {
  const w = await world(t);
  const { components } = await content(w, {
    language: 'en',
    settings: { scope: 'all', show_receiver: false },
  });
  assert.deepEqual(
    components.map((component) => component.type),
    ['text', 'card-list'],
  );
  assert.equal(components[1].items.length, 4);
  assert.equal(components[1].items[3].subtitle, '43.4 km · 12,000 ft · 555 km/h');
});

test('dump1090-fa: emergency squawk in red, ground, TIS-B without map link', async (t) => {
  const w = await world(t, { receiver: createReceiver({ source: 'dump1090-fa' }) });
  const { components } = await content(w, { language: 'en', settings: { scope: 'all' } });
  const items = Object.fromEntries(components[1].items.map((item) => [item.title, item]));
  assert.deepEqual(items.FHBXC.badge, { text: '7700', color: 'danger' });
  assert.match(items.FHBXC.description, /Squawk: 7700/);
  assert.match(items.AFR42LQ.subtitle, /on the ground/);
  assert.equal(items['2C0D4E'].links, undefined);
  assert.equal(items.DRAGO31.links[0].url, 'https://globe.adsbexchange.com/?icao=39ac41');
});

test('nothing in the radius: the heading only says so', async (t) => {
  const w = await world(t, { config: { radius: '1' } });
  const { components } = await content(w, { language: 'de' });
  assert.equal(components[0].text, 'Kein Flugzeug im Umkreis von 1 km');
  assert.deepEqual(
    components.map((component) => component.type),
    ['text', 'text'],
  );
});

test('receiver unreachable, or no address: a single heading', async (t) => {
  const w = await world(t);
  w.receiver.down = 'network';
  w.clock.advance(10000);
  await w.monitor.read();
  const down = await content(w, { language: 'es' });
  assert.deepEqual(down.components, [
    { type: 'text', variant: 'heading', text: 'Receptor inaccesible' },
  ]);
  const empty = await world(t, { config: { url: '' } });
  assert.equal((await content(empty)).components[0].text, 'Aucune adresse de récepteur');
});

test('a TTL that follows the interval', async (t) => {
  const w = await world(t, { config: { interval: '60' } });
  assert.equal((await content(w)).ttl_seconds, 60);
});
