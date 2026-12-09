// -----------------------------------------------------------------------------
// Normalization of the configuration: the receiver address typed by hand, the
// watch list, and what happens to values the manifest does not offer.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  MAX_WATCHED,
  normalizeConfig,
  parseReceiverUrl,
  parseWatchlist,
} from '../src/config.js';

test('the defaults: no receiver yet, 10 km, no ceiling, every 10 s, French', () => {
  assert.deepEqual(normalizeConfig(DEFAULT_CONFIG), {
    receiver: null,
    invalidUrl: false,
    radiusKm: 10,
    maxAltitudeFt: 0,
    intervalMs: 10000,
    watchlist: [],
    language: 'fr',
  });
  assert.deepEqual(normalizeConfig(undefined), normalizeConfig(DEFAULT_CONFIG));
});

test('the receiver address: scheme added, base kept with a trailing slash', () => {
  assert.deepEqual(parseReceiverUrl(' 192.0.2.10:8080 '), {
    base: 'http://192.0.2.10:8080/',
    display: 'http://192.0.2.10:8080/',
    explicit: false,
    authorization: null,
  });
  assert.equal(
    parseReceiverUrl('http://piaware.local/skyaware').base,
    'http://piaware.local/skyaware/',
  );
  assert.equal(
    parseReceiverUrl('https://adsb.example/tar1090/?foo#bar').base,
    'https://adsb.example/tar1090/',
  );
});

test('a full address of aircraft.json is used as is', () => {
  const receiver = parseReceiverUrl('http://192.0.2.10/dump1090/data/aircraft.json');
  assert.equal(receiver.explicit, true);
  assert.equal(receiver.base, 'http://192.0.2.10/dump1090/data/aircraft.json');
});

test('credentials in the address become a Basic header, never shown', () => {
  const receiver = parseReceiverUrl('http://pi:s%40cret@192.0.2.10/tar1090');
  assert.equal(receiver.authorization, `Basic ${Buffer.from('pi:s@cret').toString('base64')}`);
  assert.equal(receiver.base, 'http://192.0.2.10/tar1090/');
  assert.doesNotMatch(receiver.display, /cret|pi:/);
});

test('not a receiver address: invalid, said in the status', () => {
  for (const value of ['ftp://192.0.2.10', 'http://', 'http://exa mple']) {
    assert.equal(parseReceiverUrl(value), null, value);
  }
  assert.equal(normalizeConfig({ url: 'ftp://192.0.2.10' }).invalidUrl, true);
  assert.equal(normalizeConfig({ url: '  ' }).invalidUrl, false);
});

test('the watch list: capitals, any separator, prefixes, no duplicates, bounded', () => {
  assert.deepEqual(parseWatchlist('f-gxyz, samu*;3c6dd2  F-GXYZ ,,x'), [
    'F-GXYZ',
    'SAMU*',
    '3C6DD2',
  ]);
  assert.deepEqual(parseWatchlist(''), []);
  assert.deepEqual(parseWatchlist('A*B, ***'), []);
  const many = Array.from({ length: 80 }, (_, i) => `AB${i}`).join(',');
  assert.equal(parseWatchlist(many).length, MAX_WATCHED);
});

test('values the manifest does not offer fall back on the defaults', () => {
  const config = normalizeConfig({ radius: '7', max_altitude: 'x', interval: '1', language: 'it' });
  assert.equal(config.radiusKm, 10);
  assert.equal(config.maxAltitudeFt, 0);
  assert.equal(config.intervalMs, 10000);
  assert.equal(config.language, 'fr');
  const set = normalizeConfig({
    radius: '2',
    max_altitude: '5000',
    interval: '60',
    language: 'de',
  });
  assert.deepEqual(
    [set.radiusKm, set.maxAltitudeFt, set.intervalMs, set.language],
    [2, 5000, 60000, 'de'],
  );
});

test('a stray % in a password does not stop the integration', () => {
  const receiver = parseReceiverUrl('http://u:p%ss@192.0.2.10/');
  assert.equal(receiver.authorization, `Basic ${Buffer.from('u:p%ss').toString('base64')}`);
  assert.doesNotThrow(() => normalizeConfig({ url: 'http://u:p%ss@192.0.2.10/' }));
});
