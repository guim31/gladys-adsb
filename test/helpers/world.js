// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake receiver (a web server
// serving the recorded aircraft.json and receiver.json of test/fixtures under
// the paths of a given decoder), a manual clock, and the integration wired on
// top through registerHandlers. Nothing touches the network.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';

process.env.LOG_LEVEL ??= 'silent';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));

// The aircraft were recorded on 09/12/2026.
export const START = Date.parse('2026-12-09T10:00:00Z');

// A house in Toulouse (public coordinates of the city centre), where the
// recorded receiver stands.
export const HOUSE = {
  id: 'house-1',
  name: 'Maison',
  selector: 'maison',
  latitude: 43.6045,
  longitude: 1.444,
};

export const URL_BASE = 'http://192.0.2.10:8080';

// Recorded aircraft (readsb/aircraft-2.json), distance to the receiver.
export const DLH = '3c6dd2'; // DLH9TK, 35,000 ft, 3.1 km
export const SAMU = '3800f0'; // SAMU31, helicopter, 800 ft, 3.6 km
export const AFR = '39c4a1'; // AFR61AB, 3,500 ft, 3.6 km
export const RYR = '4ca123'; // RYR4ZX, 12,000 ft, 43 km
export const EZY = '3955a2'; // EZY12QK, Mode S only

const KM_PER_DEGREE = 111.195;

/**
 * Fake receiver. `layout` is the path prefix of the decoder ('' for
 * readsb/tar1090 and dump1090-fa, 'skyaware/' for PiAware…). `down`: 'network'
 * (connection refused), 'timeout', a status (503) or false. `auth`: the Basic
 * header the server requires, or null.
 */
export function createReceiver({
  layout = '',
  source = 'readsb',
  position = true,
  auth = null,
} = {}) {
  const recorded =
    source === 'readsb' ? fixture('readsb/aircraft-2.json') : fixture('dump1090-fa/aircraft.json');
  const receiverJson = fixture(`${source}/receiver.json`);
  const server = {
    json: structuredClone(recorded),
    receiverJson: position ? receiverJson : { version: '9.0', refresh: 1000, history: 120 },
    down: false,
    requests: [],
    // A frozen decoder: `now` does not move any more.
    frozen: false,
    rate: 26,

    aircraft(hex) {
      return server.json.aircraft.find((entry) => entry.hex === hex);
    },

    /** One more aircraft, copied from a recorded one. */
    add(fromHex, { hex, flight, eastKm, northKm, altitude } = {}) {
      const entry = structuredClone(server.aircraft(fromHex));
      entry.hex = hex;
      if (flight !== undefined) {
        entry.flight = flight;
      }
      if (eastKm !== undefined) {
        server.place(entry, eastKm, northKm);
      }
      if (altitude !== undefined) {
        entry.alt_baro = altitude;
      }
      server.json.aircraft.push(entry);
      return entry;
    },

    remove(hex) {
      server.json.aircraft = server.json.aircraft.filter((entry) => entry.hex !== hex);
    },

    /** Moves an aircraft to `eastKm`, `northKm` from the receiver. */
    place(entry, eastKm, northKm) {
      const latitude = HOUSE.latitude + northKm / KM_PER_DEGREE;
      entry.lat = latitude;
      entry.lon =
        HOUSE.longitude + eastKm / (KM_PER_DEGREE * Math.cos((HOUSE.latitude * Math.PI) / 180));
      entry.seen_pos = 0.5;
    },

    move(hex, eastKm, northKm) {
      server.place(server.aircraft(hex), eastKm, northKm);
    },

    /** The decoder writes its file `seconds` later. */
    advance(seconds) {
      if (!server.frozen) {
        server.json.now += seconds;
        server.json.messages += Math.round(server.rate * seconds);
      }
    },

    async fetch(input, options = {}) {
      const url = new URL(input);
      server.requests.push({ url, headers: options.headers ?? {} });
      if (server.down === 'network') {
        throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
      }
      if (server.down === 'timeout') {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      }
      const reply = (status, body) => ({
        status,
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
      });
      if (server.down) {
        return reply(server.down, 'Service Unavailable');
      }
      if (auth && options.headers?.authorization !== auth) {
        return reply(401, 'Unauthorized');
      }
      if (url.pathname === `/${layout}data/aircraft.json`) {
        return reply(200, server.json);
      }
      if (url.pathname === `/${layout}data/receiver.json`) {
        return reply(200, server.receiverJson);
      }
      // The map page of tar1090 or SkyAware: HTML, not JSON.
      if (url.pathname === `/${layout}` || url.pathname === '/') {
        return reply(200, '<!DOCTYPE html><html></html>');
      }
      return reply(404, 'Not Found');
    },
  };
  return server;
}

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

/** Lets the microtasks and the zero-delay timers run. */
export const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config (the URL defaults to the fake receiver)
 * @param {Array} [options.devices] devices already created in Gladys
 * @param {Array} [options.houses] houses of Gladys
 * @param {object} [options.receiver] from createReceiver
 * @param {boolean} [options.connect]
 */
export async function createWorld({
  config = {},
  devices = [],
  houses = [HOUSE],
  receiver = createReceiver(),
  connect = true,
  clock = createClock(),
} = {}) {
  const gladys = createFakeGladys({ config: { url: URL_BASE, ...config }, devices, houses });
  const app = registerHandlers(gladys, {
    fetch: receiver.fetch,
    timers: false,
    now: clock.now,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
    await settle();
  }
  return { gladys, fake: gladys.fake, app, monitor: app.monitor, receiver, clock };
}

/** Create the devices in Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
  return world.fake.discoveredDevices;
}

/** External id of one feature. */
export const featureId = (world, key) =>
  world.fake.discoveredDevices
    .flatMap((device) => device.features)
    .find((feature) => feature.external_id.endsWith(`:${key}`))?.external_id;

/** The last state of a feature, by key. */
export const last = (world, key) => world.fake.lastState(featureId(world, key));

/** One read of the receiver, `seconds` later (the timer of the monitor). */
export async function tick(world, seconds = 10) {
  world.clock.advance(seconds * 1000);
  world.receiver.advance(seconds);
  await world.monitor.read();
  await settle();
}

/**
 * Capture the integration's log lines at `level` and above (LOG_LEVEL is read
 * at every call). Returns the lines as `{ level, text }`.
 */
export function captureLogs(t, level = 'info') {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  const lines = [];
  const record = (...args) => {
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    const match = /^\[[^\]]+\] \[(\w+)\]/.exec(text);
    lines.push({ level: match ? match[1].toLowerCase() : 'raw', text });
  };
  t.mock.method(console, 'log', record);
  t.mock.method(console, 'error', record);
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  return lines;
}
