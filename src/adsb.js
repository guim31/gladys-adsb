// -----------------------------------------------------------------------------
// The receiver: reads the aircraft.json and receiver.json files that
// dump1090-fa, readsb and tar1090 write and serve over HTTP (format documented
// by wiedehopf/readsb, README-json.md, and FlightAware dump1090, README-json.md).
//
// Auto-detection: from a base URL, the usual paths are tried in turn; the
// first one answering a valid aircraft.json is kept. A full URL of an
// aircraft.json file is used as is.
// -----------------------------------------------------------------------------

export const CANDIDATE_PATHS = [
  'data/aircraft.json', // readsb + tar1090 (adsb.im, ultrafeeder), dump1090-fa on its port 8080
  'tar1090/data/aircraft.json', // tar1090 installed beside a decoder (lighttpd)
  'skyaware/data/aircraft.json', // FlightAware PiAware / SkyAware
  'dump1090-fa/data/aircraft.json', // older PiAware images
  'dump1090/data/aircraft.json', // dump1090-mutability
];

export const REQUEST_TIMEOUT_MS = 5000;
// A position or a message older than this is not current any more.
export const MAX_SEEN_S = 60;
const KNOT_KMH = 1.852;

export class ReceiverError extends Error {
  /**
   * @param {string} code 'unreachable' | 'http' | 'invalid' | 'notFound'
   * @param {string} message English details, for the logs
   */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * GETs a JSON document of the receiver.
 * @param {Function} fetchImpl
 * @param {string} url
 * @param {string|null} authorization
 */
export async function getJson(fetchImpl, url, authorization) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        ...(authorization ? { authorization } : {}),
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.message);
    throw new ReceiverError('unreachable', `${hostOf(url)}: ${reason}`);
  }
  if (response.status !== 200) {
    // Read and drop the body, so the connection is released.
    await response.text?.().catch(() => {});
    throw new ReceiverError('http', `${pathOf(url)}: HTTP ${response.status}`);
  }
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new ReceiverError('invalid', `${pathOf(url)}: not JSON`);
  }
}

const hostOf = (url) => new URL(url).host;
const pathOf = (url) => {
  const parsed = new URL(url);
  return `${parsed.host}${parsed.pathname}`;
};

/** Is this the aircraft.json of a decoder? */
export function isAircraftFile(json) {
  return Boolean(json) && typeof json === 'object' && Array.isArray(json.aircraft);
}

/**
 * Finds the aircraft.json below the configured address.
 * @returns {Promise<{ url: string, json: object }>}
 */
export async function discover(fetchImpl, receiver) {
  const candidates = receiver.explicit
    ? [receiver.base]
    : CANDIDATE_PATHS.map((path) => new URL(path, receiver.base).href);
  let unreachable = null;
  let refused = null;
  for (const url of candidates) {
    try {
      const json = await getJson(fetchImpl, url, receiver.authorization);
      if (isAircraftFile(json)) {
        return { url, json };
      }
    } catch (err) {
      // The host itself does not answer: no use trying the other paths.
      if (err.code === 'unreachable') {
        unreachable = err;
        break;
      }
      if (receiver.explicit) {
        throw err;
      }
      // Credentials refused on this path: another one may still answer.
      if (err.code === 'http' && /HTTP 40[13]/.test(err.message)) {
        refused ??= err;
      }
    }
  }
  if (unreachable || refused) {
    throw unreachable ?? refused;
  }
  throw new ReceiverError('notFound', `no aircraft.json below ${pathOf(receiver.base)}`);
}

/** Reads an aircraft.json found by `discover`. */
export async function readAircraft(fetchImpl, url, authorization) {
  const json = await getJson(fetchImpl, url, authorization);
  if (!isAircraftFile(json)) {
    throw new ReceiverError('invalid', `${pathOf(url)}: no aircraft list`);
  }
  return json;
}

/**
 * The position of the receiver, from the receiver.json beside aircraft.json
 * (present when the decoder was given its location). Null when absent,
 * undefined when receiver.json could not be read (worth trying again soon).
 */
export async function readReceiverPosition(fetchImpl, aircraftUrl, authorization) {
  try {
    const json = await getJson(
      fetchImpl,
      new URL('receiver.json', aircraftUrl).href,
      authorization,
    );
    return positionOf(json);
  } catch (err) {
    // No receiver.json at all (404): the decoder does not publish one.
    return err.code === 'http' && /HTTP 404/.test(err.message) ? null : undefined;
  }
}

/** A usable position from receiver.json: finite, in range, not the 0/0 of an unset decoder. */
export function positionOf(json) {
  const numeric = (value) =>
    typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  const latitude = Number(json?.lat);
  const longitude = Number(json?.lon);
  if (
    !numeric(json?.lat) ||
    !numeric(json?.lon) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    return null;
  }
  return { latitude, longitude };
}

const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const clean = (value) =>
  typeof value === 'string' && value.trim() !== '' ? value.trim().toUpperCase() : null;

/**
 * The kind of aircraft, from the ADS-B emitter category (DO-260B): A7 is a
 * rotorcraft, A1 to A6 aeroplanes, B1/B4 gliders and ultralights, B2 balloons,
 * B6 drones, C surface vehicles and obstacles.
 */
export function kindOf(category) {
  if (typeof category !== 'string') {
    return 'unknown';
  }
  if (category === 'A7') {
    return 'helicopter';
  }
  if (/^A[1-6]$/.test(category)) {
    return 'airplane';
  }
  if (/^(B[1-7]|C[1-7])$/.test(category)) {
    return 'other';
  }
  return 'unknown';
}

/**
 * The aircraft heard in the last minute, normalized. `position` is null when
 * the aircraft sent none recently (Mode S only, or a stale position).
 */
export function parseAircraft(json) {
  const list = [];
  for (const raw of json.aircraft) {
    if (!raw || typeof raw !== 'object' || typeof raw.hex !== 'string') {
      continue;
    }
    const seen = finite(raw.seen) ?? 0;
    if (seen > MAX_SEEN_S) {
      continue;
    }
    const onGround = raw.alt_baro === 'ground';
    const altitudeFt = onGround ? 0 : (finite(raw.alt_baro) ?? finite(raw.alt_geom));
    const seenPos = finite(raw.seen_pos) ?? seen;
    const lat = finite(raw.lat);
    const lon = finite(raw.lon);
    const position =
      lat !== null &&
      lon !== null &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      seenPos <= MAX_SEEN_S
        ? { latitude: lat, longitude: lon }
        : null;
    const gs = finite(raw.gs);
    list.push({
      hex: raw.hex.trim().toLowerCase(),
      callsign: clean(raw.flight),
      registration: clean(raw.r),
      typeCode: clean(raw.t),
      category: typeof raw.category === 'string' ? raw.category : null,
      kind: kindOf(raw.category),
      onGround,
      altitudeFt,
      speedKmh: gs === null ? null : gs * KNOT_KMH,
      track: finite(raw.track),
      squawk: typeof raw.squawk === 'string' ? raw.squawk : null,
      position,
    });
  }
  return list;
}

/** The name shown for an aircraft: its callsign, else its registration, else its address. */
export function labelOf(aircraft) {
  return aircraft.callsign ?? aircraft.registration ?? aircraft.hex.replace(/^~/, '').toUpperCase();
}
