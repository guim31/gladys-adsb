// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
//
// Select values are strings in the manifest (stored by Gladys as typed); the
// normalized config holds numbers.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Alert radius around the receiver, in km.
export const RADII = ['1', '2', '3', '5', '10', '15', '20', '30', '50'];
// Altitude ceiling of the "nearby" aircraft, in feet ('0': no ceiling).
export const MAX_ALTITUDES = ['0', '1000', '2000', '3000', '5000', '10000', '20000'];
// Seconds between two reads of aircraft.json.
export const INTERVALS = ['5', '10', '15', '30', '60'];

export const DEFAULT_CONFIG = {
  url: '',
  radius: '10',
  max_altitude: '0',
  interval: '10',
  watchlist: '',
  language: 'fr',
};

// At most this many entries in the watch list.
export const MAX_WATCHED = 50;

const pick = (value, allowed, fallback) =>
  allowed.includes(String(value)) ? Number(value) : Number(fallback);

/**
 * The receiver address typed by the user: a base URL (the auto-detection tries
 * the usual paths below it) or the full URL of an aircraft.json file. The
 * scheme defaults to http; credentials in the URL become a Basic header (fetch
 * refuses a URL holding them). Returns null when it is not a usable URL.
 */
export function parseReceiverUrl(value) {
  let text = String(value ?? '').trim();
  if (text === '') {
    return null;
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    text = `http://${text}`;
  }
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.hostname === '') {
    return null;
  }
  const decode = (text) => {
    try {
      return decodeURIComponent(text);
    } catch {
      // A stray % in a password: taken as typed.
      return text;
    }
  };
  const authorization =
    url.username || url.password
      ? `Basic ${Buffer.from(`${decode(url.username)}:${decode(url.password)}`).toString('base64')}`
      : null;
  url.username = '';
  url.password = '';
  url.hash = '';
  url.search = '';
  const explicit = /\.json$/i.test(url.pathname);
  if (!explicit && !url.pathname.endsWith('/')) {
    url.pathname = `${url.pathname}/`;
  }
  return {
    base: url.href,
    // The address shown in the logs and the messages: never the credentials.
    display: url.href,
    explicit,
    authorization,
  };
}

/**
 * The watch list: ICAO addresses (hex), callsigns or registrations, separated
 * by commas, semicolons or spaces, compared in capitals. A trailing `*` matches
 * a prefix of the callsign or the registration (`SAMU*`).
 */
export function parseWatchlist(value) {
  const entries = String(value ?? '')
    .toUpperCase()
    .split(/[\s,;]+/)
    .map((entry) => entry.trim())
    .filter((entry) => /^[A-Z0-9~-]{2,10}\*?$/.test(entry));
  return [...new Set(entries)].slice(0, MAX_WATCHED);
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const receiver = parseReceiverUrl(source.url);
  return {
    receiver,
    // Something was typed but is not a URL: said in the status.
    invalidUrl: receiver === null && String(source.url ?? '').trim() !== '',
    radiusKm: pick(source.radius, RADII, DEFAULT_CONFIG.radius),
    maxAltitudeFt: pick(source.max_altitude, MAX_ALTITUDES, DEFAULT_CONFIG.max_altitude),
    intervalMs: pick(source.interval, INTERVALS, DEFAULT_CONFIG.interval) * 1000,
    watchlist: parseWatchlist(source.watchlist),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
