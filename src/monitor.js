// -----------------------------------------------------------------------------
// The monitor: reads the receiver at the interval of the configuration,
// publishes the states of the two devices, fires the scene triggers and
// serves the widget and the actions.
//
// Position: the receiver.json of the decoder when it holds one, else the
// first located house of Gladys. Without either, only the receiver counters
// are published (no distance can be measured).
//
// Triggers: "aircraft entered the radius" once per aircraft and visit (it must
// stay out of the radius for EXIT_GRACE_MS before it can fire again), "watched
// aircraft seen" once per appearance (gone for WATCH_REARM_MS before it fires
// again). The first read after a start or a new configuration fires nothing:
// what is there already is not news.
//
// States: `publishChangedStates` sends only what changed, plus a heartbeat
// every 12 hours. The coordinates are never logged.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import {
  MAX_SEEN_S,
  discover,
  labelOf,
  parseAircraft,
  readAircraft,
  readReceiverPosition,
} from './adsb.js';
import {
  MAX_AIRCRAFT,
  MAX_ALTITUDE_FT,
  MAX_RANGE_KM,
  MAX_RATE,
  MIN_ALTITUDE_FT,
  buildDevices,
  deviceIds,
} from './device.js';
import { distanceKm } from './geo.js';
import { STATUS, describe, render } from './messages.js';

const logger = createLogger({ name: 'adsb' });

export const WIDGET_KEY = 'aircraft';
export const TRIGGERS = { ENTERED: 'aircraft_entered', WATCHED: 'watched_aircraft_seen' };
export const KINDS = ['airplane', 'helicopter', 'other', 'unknown'];

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export const DEFAULT_TIMINGS = {
  heartbeatMs: 12 * HOUR,
  // An aircraft out of the radius this long can fire "entered" again.
  exitGraceMs: 2 * MINUTE,
  // A watched aircraft gone this long fires "seen" again when it comes back.
  watchRearmMs: 10 * MINUTE,
  // aircraft.json unchanged this long: the decoder stopped.
  staleMs: MAX_SEEN_S * SECOND,
  // receiver.json and the houses of Gladys are read again this often.
  positionMaxAgeMs: HOUR,
  // A receiver.json that failed to answer is read again this soon.
  positionRetryMs: 2 * MINUTE,
  // requestWidgetRefresh is rate-limited to one call every 10 s by the core.
  widgetRefreshMs: 10 * SECOND,
};

// Scene events fired in one read at most (the core takes 300 a minute).
export const MAX_EVENTS_PER_READ = 10;

const round1 = (value) => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class Monitor {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK fake)
   * @param {Function} [options.fetch] fetch
   * @param {boolean} [options.timers] false: no background timer (tests drive the reads)
   * @param {Function} [options.now] clock in ms
   * @param {object} [options.timings] overrides of DEFAULT_TIMINGS
   */
  constructor({ gladys, fetch: fetchImpl, timers = true, now, timings }) {
    this.gladys = gladys;
    this.fetch = fetchImpl ?? ((...args) => fetch(...args));
    this.timers = timers;
    this.now = now ?? (() => Date.now());
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.config = null;
    this.stopped = false;
    this.timer = null;
    this.reading = null;
    this.resetReceiver();
    this.house = undefined;
    this.houseReadAt = -Infinity;
    this.statusKey = undefined;
    this.lastRefreshAt = -Infinity;
    this.refreshTimer = null;
    this.signature = null;
    // Keys of the failures already logged, so a repeated one is not logged again.
    this.failing = new Set();
  }

  /** Forgets everything learnt from the receiver (a new address). */
  resetReceiver() {
    this.aircraftUrl = null;
    this.receiverPosition = null;
    this.receiverPositionReadAt = -Infinity;
    this.previous = null;
    this.dataNow = null;
    this.dataChangedAt = null;
    this.error = null;
    this.snapshot = null;
    this.inside = new Map();
    this.watched = new Map();
    this.seeded = false;
  }

  /** Log a failure once (warn or error), then at debug until `recovered(key)`. */
  failed(key, level, message) {
    if (this.failing.has(key)) {
      logger.debug(message);
      return;
    }
    this.failing.add(key);
    logger[level](message);
  }

  /** One line when a failure logged by `failed(key)` is over. */
  recovered(key, message) {
    if (this.failing.delete(key)) {
      logger.info(message);
    }
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    this.config = config;
    await this.publishDiscovered();
    logger.info(
      `Started: alert radius ${config.radiusKm} km${config.maxAltitudeFt ? ` below ${config.maxAltitudeFt} ft` : ''}, read every ${config.intervalMs / SECOND} s, ${config.watchlist.length} watched aircraft`,
    );
    await this.read();
    this.schedule();
  }

  /** Reconnection to Gladys: it may have restarted, publish everything again. */
  async resync(config) {
    this.config = config;
    this.houseReadAt = -Infinity;
    await this.publishDiscovered();
    this.statusKey = undefined;
    this.gladys.forgetPublishedStates?.();
    await this.read();
    this.requestRefresh();
  }

  async reconfigure(config) {
    await this.reading;
    const previous = this.config;
    this.config = config;
    logger.info('Configuration saved');
    if (config.language !== previous?.language) {
      await this.publishDiscovered();
      // The text of the nearest aircraft is in the language of the configuration.
      this.gladys.forgetPublishedStates?.();
    }
    if (config.receiver?.base !== previous?.receiver?.base) {
      this.resetReceiver();
    } else {
      // A new radius, ceiling or watch list: what is there already is not news.
      this.seeded = false;
    }
    this.houseReadAt = -Infinity;
    this.statusKey = undefined;
    await this.read();
    this.schedule();
    this.requestRefresh();
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    clearTimeout(this.refreshTimer);
    this.timer = null;
    await this.reading?.catch(() => {});
  }

  /** The next read, one interval after the end of the last one (never two at once). */
  schedule() {
    if (!this.timers || this.stopped) {
      return;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      await this.read().catch((err) => logger.debug(`Read failed: ${err.message}`));
      this.schedule();
    }, this.config.intervalMs);
    this.timer.unref?.();
  }

  async publishDiscovered() {
    await this.gladys.publishDiscoveredDevices(buildDevices(this.gladys, this.config.language));
  }

  isCreated(externalId) {
    return (this.gladys.devices ?? []).some((device) => device.external_id === externalId);
  }

  // --- Reading the receiver --------------------------------------------------

  /** One read of the receiver; a read in progress is shared. */
  read() {
    if (this.reading) {
      return this.reading;
    }
    this.reading = this.runRead().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  async runRead() {
    if (this.stopped) {
      return;
    }
    const { receiver } = this.config;
    if (!receiver) {
      this.snapshot = null;
      await this.updateConnectionStatus();
      return;
    }
    let json;
    try {
      json = await this.fetchAircraft(receiver);
    } catch (err) {
      this.error = err;
      this.snapshot = null;
      this.failed('receiver', 'warn', `Receiver unreachable: ${err.message}`);
      // The decoder may have moved (a reinstallation): look for it again.
      if (!receiver.explicit && ['http', 'invalid'].includes(err.code)) {
        this.aircraftUrl = null;
      }
      await this.updateConnectionStatus();
      return;
    }
    this.error = null;
    const now = this.now();
    // The decoder writes its file every second: a `now` that does not move is a stopped decoder.
    const dataNow = typeof json.now === 'number' ? json.now : null;
    if (dataNow === null || dataNow !== this.dataNow) {
      this.dataNow = dataNow;
      this.dataChangedAt = now;
    } else if (now - this.dataChangedAt >= this.timings.staleMs) {
      this.error = { code: 'stale' };
      this.snapshot = null;
      this.failed('stale', 'warn', 'The aircraft.json of the receiver does not change any more');
      await this.updateConnectionStatus();
      return;
    }
    this.recovered('stale', 'The aircraft.json of the receiver changes again');
    this.recovered('receiver', 'The receiver answers again');
    const position = await this.position();
    this.snapshot = this.analyse(json, position, now);
    logger.debug(
      `Read: ${this.snapshot.tracked} aircraft, ${this.snapshot.positioned} with position, ${this.snapshot.inRadius.length} in the radius`,
    );
    const events = this.track(this.snapshot, now);
    await this.publishStates();
    await this.updateConnectionStatus();
    this.refreshIfChanged();
    await this.fireAll(events);
  }

  async fetchAircraft(receiver) {
    if (this.aircraftUrl) {
      return readAircraft(this.fetch, this.aircraftUrl, receiver.authorization);
    }
    const { url, json } = await discover(this.fetch, receiver);
    this.aircraftUrl = url;
    this.receiverPositionReadAt = -Infinity;
    logger.info(`Receiver found: ${new URL(url).pathname}`);
    return json;
  }

  /** The position of the receiver: its receiver.json, else the first located house. */
  async position() {
    const now = this.now();
    if (now - this.receiverPositionReadAt >= this.timings.positionMaxAgeMs) {
      const position = await readReceiverPosition(
        this.fetch,
        this.aircraftUrl,
        this.config.receiver.authorization,
      );
      if (position === undefined) {
        // receiver.json did not answer: tried again a few minutes later, not in an hour.
        this.receiverPositionReadAt =
          now - this.timings.positionMaxAgeMs + this.timings.positionRetryMs;
      } else {
        this.receiverPositionReadAt = now;
        this.receiverPosition = position;
      }
    }
    if (this.receiverPosition) {
      return { ...this.receiverPosition, source: 'receiver' };
    }
    if (now - this.houseReadAt >= this.timings.positionMaxAgeMs) {
      try {
        const houses = await this.gladys.getHouses();
        this.house =
          houses.find(
            (house) => Number.isFinite(house.latitude) && Number.isFinite(house.longitude),
          ) ?? null;
        this.houseReadAt = now;
        this.recovered('houses', 'The houses of Gladys are readable again');
      } catch (err) {
        this.failed('houses', 'warn', `Cannot read the houses of Gladys: ${err.message}`);
      }
    }
    return this.house
      ? { latitude: this.house.latitude, longitude: this.house.longitude, source: 'house' }
      : null;
  }

  /** What the devices, the widget and the actions show, from one aircraft.json. */
  analyse(json, position, now) {
    const { radiusKm, maxAltitudeFt } = this.config;
    const aircraft = parseAircraft(json).map((entry) => ({
      ...entry,
      label: labelOf(entry),
      distanceKm:
        position && entry.position
          ? distanceKm(
              position.latitude,
              position.longitude,
              entry.position.latitude,
              entry.position.longitude,
            )
          : null,
    }));
    const positioned = aircraft.filter((entry) => entry.position !== null);
    const below = (entry) =>
      maxAltitudeFt === 0 || entry.altitudeFt === null || entry.altitudeFt <= maxAltitudeFt;
    const nearby = positioned
      .filter((entry) => entry.distanceKm !== null && below(entry))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    const ranges = positioned
      .map((entry) => entry.distanceKm)
      // A distance beyond any receiver's range is a bad position.
      .filter((distance) => distance !== null && distance <= MAX_RANGE_KM);
    // Messages per second, from the total counter of the decoder.
    let rate = null;
    const messages = typeof json.messages === 'number' ? json.messages : null;
    if (this.previous && messages !== null && json.now > this.previous.now) {
      const delta = messages - this.previous.messages;
      if (delta >= 0) {
        rate = Math.round(delta / (json.now - this.previous.now));
      }
    }
    if (messages !== null && typeof json.now === 'number') {
      this.previous = { now: json.now, messages };
    }
    return {
      readAt: now,
      position,
      aircraft,
      tracked: aircraft.length,
      positioned: positioned.length,
      rate,
      maxRangeKm: position ? Math.max(0, ...ranges) : null,
      nearby,
      inRadius: nearby.filter((entry) => entry.distanceKm <= radiusKm),
      nearest: nearby[0] ?? null,
    };
  }

  /** The watch list entry an aircraft matches, or null. */
  watchEntry(aircraft) {
    for (const entry of this.config.watchlist) {
      const names = [aircraft.hex.toUpperCase(), aircraft.callsign, aircraft.registration].filter(
        Boolean,
      );
      if (entry.endsWith('*')) {
        const prefix = entry.slice(0, -1);
        if (names.some((name) => name.startsWith(prefix))) {
          return entry;
        }
      } else if (names.includes(entry)) {
        return entry;
      }
    }
    return null;
  }

  /** Updates who is inside and who is watched; returns the scene events to fire. */
  track(snapshot, now) {
    const events = [];
    const seeding = !this.seeded;
    for (const aircraft of snapshot.inRadius) {
      if (!this.inside.has(aircraft.hex) && !seeding) {
        events.push({ key: TRIGGERS.ENTERED, aircraft });
      }
      this.inside.set(aircraft.hex, now);
    }
    for (const [hex, at] of this.inside) {
      if (now - at > this.timings.exitGraceMs) {
        this.inside.delete(hex);
      }
    }
    if (this.config.watchlist.length > 0) {
      for (const aircraft of snapshot.aircraft) {
        const entry = this.watchEntry(aircraft);
        if (entry === null) {
          continue;
        }
        if (!this.watched.has(aircraft.hex) && !seeding) {
          events.push({ key: TRIGGERS.WATCHED, aircraft, entry });
        }
        this.watched.set(aircraft.hex, now);
      }
    }
    for (const [hex, at] of this.watched) {
      if (now - at > this.timings.watchRearmMs) {
        this.watched.delete(hex);
      }
    }
    if (seeding) {
      logger.debug(`First read: ${snapshot.inRadius.length} aircraft in the radius, no trigger`);
    }
    this.seeded = true;
    return events;
  }

  // --- Scene triggers ------------------------------------------------------------

  async fireAll(events) {
    for (const [index, event] of events.entries()) {
      if (index >= MAX_EVENTS_PER_READ) {
        logger.debug(`${events.length - index} more scene event(s) not sent`);
        break;
      }
      await this.fire(event);
    }
  }

  async fire({ key, aircraft, entry }) {
    logger.debug(`${key}: ${describe(aircraft, 'en')}`);
    try {
      await this.gladys.publishSceneEvent(key, this.eventData(aircraft, entry));
      this.recovered('scene', 'Scene triggers work again');
    } catch (err) {
      this.failed('scene', 'warn', `Firing the scene trigger failed: ${err.message}`);
    }
  }

  /** The flat data of a scene event (fields, then variables of the manifest). */
  eventData(aircraft, entry) {
    const data = {
      kind: aircraft.kind,
      hex: aircraft.hex.toUpperCase(),
      label: aircraft.label,
      callsign: aircraft.callsign,
      registration: aircraft.registration,
      type_code: aircraft.typeCode,
      distance_km: aircraft.distanceKm === null ? null : round1(aircraft.distanceKm),
      altitude_ft: aircraft.altitudeFt,
      speed_kmh: aircraft.speedKmh === null ? null : Math.round(aircraft.speedKmh),
      summary: describe(aircraft, this.config.language),
    };
    if (entry === undefined) {
      data.watched = this.watchEntry(aircraft) !== null;
    } else {
      data.entry = entry;
    }
    return data;
  }

  // --- States ----------------------------------------------------------------------

  statesOf() {
    const snapshot = this.snapshot;
    if (!snapshot) {
      return [];
    }
    const ids = deviceIds(this.gladys);
    const states = [];
    if (this.isCreated(ids.receiver)) {
      states.push(
        {
          device_feature_external_id: ids.aircraft,
          state: Math.min(snapshot.tracked, MAX_AIRCRAFT),
        },
        {
          device_feature_external_id: ids.positioned,
          state: Math.min(snapshot.positioned, MAX_AIRCRAFT),
        },
      );
      if (snapshot.rate !== null) {
        states.push({
          device_feature_external_id: ids.messageRate,
          state: clamp(snapshot.rate, 0, MAX_RATE),
        });
      }
      if (snapshot.maxRangeKm !== null) {
        states.push({
          device_feature_external_id: ids.maxRange,
          state: Math.round(snapshot.maxRangeKm),
        });
      }
    }
    if (this.isCreated(ids.nearby) && snapshot.position) {
      states.push({
        device_feature_external_id: ids.inRadius,
        state: Math.min(snapshot.inRadius.length, MAX_AIRCRAFT),
      });
      const nearest = snapshot.nearest;
      if (nearest) {
        states.push(
          {
            device_feature_external_id: ids.nearestDistance,
            state: clamp(round1(nearest.distanceKm), 0, MAX_RANGE_KM),
          },
          { device_feature_external_id: ids.nearestCallsign, text: nearest.label },
        );
        if (nearest.altitudeFt !== null) {
          states.push({
            device_feature_external_id: ids.nearestAltitude,
            state: clamp(Math.round(nearest.altitudeFt), MIN_ALTITUDE_FT, MAX_ALTITUDE_FT),
          });
        }
      } else {
        states.push({
          device_feature_external_id: ids.nearestCallsign,
          text: NO_AIRCRAFT[this.config.language] ?? NO_AIRCRAFT.en,
        });
      }
    }
    return states;
  }

  async publishStates() {
    const states = this.statesOf();
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.recovered('publish', 'Publishing the states works again');
    } catch (err) {
      // Sent again at the next read (the SDK forgets what Gladys refused).
      this.failed('publish', 'warn', `Publishing the states failed: ${err.message}`);
    }
  }

  /** The connection status: what is wrong, as a multi-language object, or undefined. */
  problem() {
    if (!this.config.receiver) {
      return render(STATUS, this.config.invalidUrl ? 'invalidUrl' : 'noUrl');
    }
    if (this.error) {
      const code = this.error.code ?? 'unreachable';
      if (code === 'http') {
        const detail = /HTTP \d+/.exec(this.error.message)?.[0] ?? 'HTTP';
        return render(STATUS, 'http', { detail });
      }
      return render(STATUS, code in STATUS.en ? code : 'unreachable');
    }
    if (this.snapshot && !this.snapshot.position) {
      return render(STATUS, 'noPosition');
    }
    return undefined;
  }

  async updateConnectionStatus() {
    if (this.stopped || !this.config) {
      return;
    }
    const message = this.problem();
    const connected = this.snapshot !== null;
    const key = JSON.stringify([connected, message]);
    if (key === this.statusKey) {
      return;
    }
    this.statusKey = key;
    await this.gladys.setConnectionStatus(connected, message).catch(() => {});
  }

  // --- Gladys events -----------------------------------------------------------------

  async onDeviceCreated(device) {
    const ids = deviceIds(this.gladys);
    if (![ids.receiver, ids.nearby].includes(device?.external_id)) {
      return;
    }
    // The SDK forgot the states of the device: everything is published again.
    await this.publishStates();
    this.requestRefresh();
  }

  /** onPoll fallback: should_poll is false, but a Gladys polling anyway gets an answer. */
  async poll() {
    await this.publishStates();
  }

  /** The latest read, renewed when it is older than the interval. */
  async fresh() {
    const age = this.snapshot ? this.now() - this.snapshot.readAt : Infinity;
    if (age >= this.config.intervalMs || this.reading) {
      await this.read();
    }
    return this.snapshot;
  }

  // --- Widget -------------------------------------------------------------------------

  refreshIfChanged() {
    const snapshot = this.snapshot;
    const signature = snapshot
      ? `${snapshot.inRadius.map((entry) => entry.hex).join(',')}|${snapshot.nearest?.hex ?? ''}`
      : 'none';
    if (signature !== this.signature) {
      this.signature = signature;
      this.requestRefresh();
    }
  }

  requestRefresh() {
    if (this.stopped) {
      return;
    }
    const now = this.now();
    const wait = this.lastRefreshAt + this.timings.widgetRefreshMs - now;
    if (wait <= 0) {
      this.lastRefreshAt = now;
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } else if (this.timers && !this.refreshTimer) {
      this.refreshTimer = setTimeout(() => {
        this.refreshTimer = null;
        this.requestRefresh();
      }, wait);
      this.refreshTimer.unref?.();
    }
  }
}

// The text of the nearest aircraft when there is none.
export const NO_AIRCRAFT = { en: 'None', fr: 'Aucun', de: 'Keines', es: 'Ninguno' };
