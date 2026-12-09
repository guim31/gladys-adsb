// -----------------------------------------------------------------------------
// The two Gladys devices of the integration (couples checked against the
// Gladys front, see test/gladys-rules.test.js):
//
// "ADS-B receiver" (receiver):
//   - aircraft           counter-sensor/integer: aircraft heard in the last minute;
//   - positioned         counter-sensor/integer: those of them with a position;
//   - message_rate       counter-sensor/integer: messages decoded per second;
//   - max_range          distance-sensor/decimal, km: the farthest aircraft
//                        with a position, now.
//
// "Nearby aircraft" (nearby), within the altitude ceiling of the configuration:
//   - in_radius          counter-sensor/integer: aircraft within the alert radius;
//   - nearest_distance   distance-sensor/decimal, km: the nearest aircraft;
//   - nearest_altitude   distance-sensor/decimal, feet: its altitude;
//   - nearest_callsign   text/text: its callsign (else registration, else address).
//
// Published with should_poll: false: a timer of the container reads the
// receiver (src/monitor.js). The platform ids are fixed: one receiver per
// Gladys.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

export const RECEIVER = 'receiver';
export const NEARBY = 'nearby';
export const FEATURE_KEYS = {
  AIRCRAFT: 'aircraft',
  POSITIONED: 'positioned',
  MESSAGE_RATE: 'message_rate',
  MAX_RANGE: 'max_range',
  IN_RADIUS: 'in_radius',
  NEAREST_DISTANCE: 'nearest_distance',
  NEAREST_ALTITUDE: 'nearest_altitude',
  NEAREST_CALLSIGN: 'nearest_callsign',
};

// Display bounds (the core never enforces them). The best ground receivers
// hear aircraft 400 to 450 km away; a decoder counts a few thousand aircraft
// at most; airliners cruise below 45,000 ft, a few aircraft fly near 60,000;
// an airfield below sea level gives a slightly negative altitude.
export const MAX_AIRCRAFT = 5000;
export const MAX_RATE = 100000;
export const MAX_RANGE_KM = 1000;
export const MIN_ALTITUDE_FT = -2000;
export const MAX_ALTITUDE_FT = 60000;

// Feature names, frozen at creation in Gladys (language of the configuration).
export const NAMES = {
  en: {
    receiver: 'ADS-B receiver',
    nearby: 'Nearby aircraft',
    aircraft: 'Aircraft tracked',
    positioned: 'Aircraft with position',
    message_rate: 'Messages per second',
    max_range: 'Farthest aircraft',
    in_radius: 'Aircraft in the radius',
    nearest_distance: 'Nearest aircraft distance',
    nearest_altitude: 'Nearest aircraft altitude',
    nearest_callsign: 'Nearest aircraft',
  },
  fr: {
    receiver: 'Récepteur ADS-B',
    nearby: 'Avions à proximité',
    aircraft: 'Avions suivis',
    positioned: 'Avions avec position',
    message_rate: 'Messages par seconde',
    max_range: 'Avion le plus lointain',
    in_radius: 'Avions dans le rayon',
    nearest_distance: "Distance de l'avion le plus proche",
    nearest_altitude: "Altitude de l'avion le plus proche",
    nearest_callsign: 'Avion le plus proche',
  },
  de: {
    receiver: 'ADS-B-Empfänger',
    nearby: 'Flugzeuge in der Nähe',
    aircraft: 'Verfolgte Flugzeuge',
    positioned: 'Flugzeuge mit Position',
    message_rate: 'Nachrichten pro Sekunde',
    max_range: 'Entferntestes Flugzeug',
    in_radius: 'Flugzeuge im Radius',
    nearest_distance: 'Entfernung des nächsten Flugzeugs',
    nearest_altitude: 'Höhe des nächsten Flugzeugs',
    nearest_callsign: 'Nächstes Flugzeug',
  },
  es: {
    receiver: 'Receptor ADS-B',
    nearby: 'Aviones cercanos',
    aircraft: 'Aviones seguidos',
    positioned: 'Aviones con posición',
    message_rate: 'Mensajes por segundo',
    max_range: 'Avión más lejano',
    in_radius: 'Aviones en el radio',
    nearest_distance: 'Distancia del avión más cercano',
    nearest_altitude: 'Altitud del avión más cercano',
    nearest_callsign: 'Avión más cercano',
  },
};

/** External ids of the devices and of their features. */
export function deviceIds(gladys) {
  const receiver = gladys.externalIds(RECEIVER, RECEIVER);
  const nearby = gladys.externalIds(NEARBY, NEARBY);
  const K = FEATURE_KEYS;
  return {
    receiver: receiver.device,
    nearby: nearby.device,
    aircraft: receiver.feature(K.AIRCRAFT),
    positioned: receiver.feature(K.POSITIONED),
    messageRate: receiver.feature(K.MESSAGE_RATE),
    maxRange: receiver.feature(K.MAX_RANGE),
    inRadius: nearby.feature(K.IN_RADIUS),
    nearestDistance: nearby.feature(K.NEAREST_DISTANCE),
    nearestAltitude: nearby.feature(K.NEAREST_ALTITUDE),
    nearestCallsign: nearby.feature(K.NEAREST_CALLSIGN),
  };
}

const sensor = (name, externalId, category, type, extra) => ({
  name,
  external_id: externalId,
  category,
  type,
  read_only: true,
  has_feedback: false,
  ...extra,
});

/** The discovery payload of the two devices. */
export function buildDevices(gladys, language = 'fr') {
  const ids = deviceIds(gladys);
  const names = NAMES[language] ?? NAMES.fr;
  const { DISTANCE_SENSOR, COUNTER_SENSOR, TEXT } = DEVICE_FEATURE_CATEGORIES;
  const { KM, FEET } = DEVICE_FEATURE_UNITS;
  const counter = (key, id, max, keepHistory = true) =>
    sensor(names[key], id, COUNTER_SENSOR, TYPES.SENSOR.INTEGER, {
      keep_history: keepHistory,
      min: 0,
      max,
    });
  return [
    {
      name: names.receiver,
      external_id: ids.receiver,
      model: 'aircraft.json',
      should_poll: false,
      params: [],
      features: [
        counter('aircraft', ids.aircraft, MAX_AIRCRAFT),
        counter('positioned', ids.positioned, MAX_AIRCRAFT),
        counter('message_rate', ids.messageRate, MAX_RATE),
        sensor(names.max_range, ids.maxRange, DISTANCE_SENSOR, TYPES.SENSOR.DECIMAL, {
          unit: KM,
          keep_history: true,
          min: 0,
          max: MAX_RANGE_KM,
        }),
      ],
    },
    {
      name: names.nearby,
      external_id: ids.nearby,
      model: 'ADS-B',
      should_poll: false,
      params: [],
      features: [
        counter('in_radius', ids.inRadius, MAX_AIRCRAFT),
        // The nearest aircraft changes all the time: its history says little.
        sensor(names.nearest_distance, ids.nearestDistance, DISTANCE_SENSOR, TYPES.SENSOR.DECIMAL, {
          unit: KM,
          keep_history: false,
          min: 0,
          max: MAX_RANGE_KM,
        }),
        sensor(names.nearest_altitude, ids.nearestAltitude, DISTANCE_SENSOR, TYPES.SENSOR.DECIMAL, {
          unit: FEET,
          keep_history: false,
          min: MIN_ALTITUDE_FT,
          max: MAX_ALTITUDE_FT,
        }),
        sensor(names.nearest_callsign, ids.nearestCallsign, TEXT, TYPES.TEXT.TEXT, {
          keep_history: false,
          min: 0,
          max: 0,
        }),
      ],
    },
  ];
}
