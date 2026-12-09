// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `aircraft`.
//
// A heading with the number of aircraft in the alert radius, then the nearest
// aircraft as a `card-list` (8 rows at most, the core's cap), nearest first:
// the callsign as title, distance, altitude and speed as subtitle, the type
// code as badge (red on an emergency squawk). Tapping a row opens the core's
// detail panel with the other details and a link to the aircraft on the
// ADS-B Exchange map. The footer sums up the receiver.
// Settings: which aircraft the list shows (in the radius, or the nearest
// ones whatever their distance) and the footer, which can be hidden.
// Budget: 2 texts, 1 card-list.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { LANGUAGES } from './config.js';
import { formatNumber } from './messages.js';
import { WIDGET_KEY } from './monitor.js';

export const MAX_ITEMS = 8;
export const SCOPES = ['radius', 'all'];
// Hijack, radio failure, emergency.
const EMERGENCY_SQUAWKS = ['7500', '7600', '7700'];

export const TEXT = {
  waiting: {
    en: 'Waiting for the receiver…',
    fr: 'En attente du récepteur…',
    de: 'Warte auf den Empfänger…',
    es: 'Esperando al receptor…',
  },
  unreachable: {
    en: 'Receiver unreachable',
    fr: 'Récepteur injoignable',
    de: 'Empfänger nicht erreichbar',
    es: 'Receptor inaccesible',
  },
  noAddress: {
    en: 'No receiver address',
    fr: 'Aucune adresse de récepteur',
    de: 'Keine Empfängeradresse',
    es: 'Sin dirección de receptor',
  },
  stale: {
    en: 'Decoder stopped',
    fr: 'Décodeur arrêté',
    de: 'Decoder gestoppt',
    es: 'Decodificador detenido',
  },
  noPosition: {
    en: 'Receiver position unknown',
    fr: 'Position du récepteur inconnue',
    de: 'Position des Empfängers unbekannt',
    es: 'Posición del receptor desconocida',
  },
  none: {
    en: 'No aircraft within ',
    fr: 'Aucun avion à moins de ',
    de: 'Kein Flugzeug im Umkreis von ',
    es: 'Ningún avión a menos de ',
  },
  one: {
    en: '1 aircraft within ',
    fr: '1 avion à moins de ',
    de: '1 Flugzeug im Umkreis von ',
    es: '1 avión a menos de ',
  },
  many: {
    en: ' aircraft within ',
    fr: ' avions à moins de ',
    de: ' Flugzeuge im Umkreis von ',
    es: ' aviones a menos de ',
  },
  receiver: { en: 'Receiver', fr: 'Récepteur', de: 'Empfänger', es: 'Receptor' },
  aircraft: { en: 'aircraft', fr: 'avions', de: 'Flugzeuge', es: 'aviones' },
  address: { en: 'ICAO address', fr: 'Adresse OACI', de: 'ICAO-Adresse', es: 'Dirección OACI' },
  registration: {
    en: 'Registration',
    fr: 'Immatriculation',
    de: 'Kennzeichen',
    es: 'Matrícula',
  },
  type: { en: 'Type', fr: 'Type', de: 'Typ', es: 'Tipo' },
  squawk: { en: 'Squawk', fr: 'Transpondeur', de: 'Squawk', es: 'Squawk' },
  track: { en: 'Track', fr: 'Cap', de: 'Kurs', es: 'Rumbo' },
  ground: { en: 'on the ground', fr: 'au sol', de: 'am Boden', es: 'en tierra' },
  map: {
    en: 'ADS-B Exchange map',
    fr: 'Carte ADS-B Exchange',
    de: 'ADS-B-Exchange-Karte',
    es: 'Mapa ADS-B Exchange',
  },
  airplane: { en: 'Plane', fr: 'Avion', de: 'Flugzeug', es: 'Avión' },
  helicopter: { en: 'Helicopter', fr: 'Hélico', de: 'Hubschrauber', es: 'Helicóptero' },
  other: { en: 'Other', fr: 'Autre', de: 'Andere', es: 'Otro' },
  unknown: { en: 'Aircraft', fr: 'Aéronef', de: 'Luftfahrzeug', es: 'Aeronave' },
};

const t = (text, language) => text[language] ?? text.en;
const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

function heading(snapshot, radiusKm, language) {
  if (!snapshot) {
    return null;
  }
  if (!snapshot.position) {
    return t(TEXT.noPosition, language);
  }
  const radius = `${formatNumber(radiusKm, language)} km`;
  const count = snapshot.inRadius.length;
  if (count === 0) {
    return `${t(TEXT.none, language)}${radius}`;
  }
  return count === 1
    ? `${t(TEXT.one, language)}${radius}`
    : `${count}${t(TEXT.many, language)}${radius}`;
}

/** The altitude of an aircraft in words: "3,500 ft", "on the ground", or null. */
function altitude(aircraft, language) {
  if (aircraft.onGround) {
    return t(TEXT.ground, language);
  }
  return aircraft.altitudeFt === null
    ? null
    : `${formatNumber(aircraft.altitudeFt, language, 0)} ft`;
}

/** One row of the list, and its detail panel. */
export function itemOf(aircraft, language) {
  const label = (text) => `${t(text, language)}${language === 'fr' ? ' :' : ':'} `;
  const speed =
    aircraft.speedKmh === null ? null : `${formatNumber(aircraft.speedKmh, language, 0)} km/h`;
  const emergency = EMERGENCY_SQUAWKS.includes(aircraft.squawk);
  const lines = [
    `${label(TEXT.address)}${aircraft.hex.toUpperCase()}`,
    aircraft.registration ? `${label(TEXT.registration)}${aircraft.registration}` : null,
    aircraft.typeCode ? `${label(TEXT.type)}${aircraft.typeCode}` : null,
    aircraft.squawk ? `${label(TEXT.squawk)}${aircraft.squawk}` : null,
    aircraft.track === null ? null : `${label(TEXT.track)}${Math.round(aircraft.track)}°`,
  ];
  const item = {
    title: clip(aircraft.label, 60),
    subtitle: clip(
      [`${formatNumber(aircraft.distanceKm, language)} km`, altitude(aircraft, language), speed]
        .filter(Boolean)
        .join(' · '),
      60,
    ),
    badge: {
      text: clip(
        emergency ? aircraft.squawk : (aircraft.typeCode ?? t(TEXT[aircraft.kind], language)),
        16,
      ),
      color: emergency ? WIDGET_COLORS.DANGER : WIDGET_COLORS.INFO,
    },
    description: lines.filter(Boolean).join('\n'),
  };
  // Not for the non-ICAO addresses (TIS-B, `~` prefix): no map knows them.
  if (/^[0-9a-f]{6}$/.test(aircraft.hex)) {
    item.links = [
      {
        url: `https://globe.adsbexchange.com/?icao=${aircraft.hex}`,
        label: t(TEXT.map, language),
      },
    ];
  }
  return item;
}

/** The footer: "Receiver: 42 aircraft · 1,234 msg/s". */
function footer(snapshot, language) {
  const parts = [`${formatNumber(snapshot.tracked, language, 0)} ${t(TEXT.aircraft, language)}`];
  if (snapshot.rate !== null) {
    parts.push(`${formatNumber(snapshot.rate, language, 0)} msg/s`);
  }
  const colon = language === 'fr' ? ' : ' : ': ';
  return `${t(TEXT.receiver, language)}${colon}${parts.join(' · ')}`;
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(monitor, { language = 'en', settings = {} } = {}) {
      const lang = LANGUAGES.includes(language) ? language : 'en';
      const scope = SCOPES.includes(settings.scope) ? settings.scope : 'radius';
      const showReceiver = settings.show_receiver !== false;
      const snapshot = monitor.snapshot;
      const ttl = Math.max(10, Math.round(monitor.config.intervalMs / 1000));
      if (!snapshot) {
        const text = !monitor.config.receiver
          ? TEXT.noAddress
          : monitor.error?.code === 'stale'
            ? TEXT.stale
            : monitor.error
              ? TEXT.unreachable
              : TEXT.waiting;
        return {
          ttl_seconds: ttl,
          components: [{ type: 'text', variant: 'heading', text: t(text, lang) }],
        };
      }
      const components = [
        {
          type: 'text',
          variant: 'heading',
          text: heading(snapshot, monitor.config.radiusKm, lang),
        },
      ];
      const list = (scope === 'all' ? snapshot.nearby : snapshot.inRadius).slice(0, MAX_ITEMS);
      if (list.length > 0) {
        components.push({
          type: 'card-list',
          display: 'list',
          items: list.map((aircraft) => itemOf(aircraft, lang)),
        });
      }
      if (showReceiver) {
        components.push({ type: 'text', variant: 'caption', text: footer(snapshot, lang) });
      }
      return { ttl_seconds: ttl, components };
    },
  },
};
