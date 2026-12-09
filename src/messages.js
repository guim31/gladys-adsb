// -----------------------------------------------------------------------------
// Texts sent from the container (connection status, action and scene
// messages, scene variables), in the four languages of the Gladys interface.
// Entries are strings or functions of one parameter object. German says "du",
// Spanish "usted". Callsigns and type codes are not translated.
// -----------------------------------------------------------------------------

import { LANGUAGES } from './config.js';

const LOCALES = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' };

/** A number in the conventions of the language (decimal comma, thousands). */
export function formatNumber(value, language, digits = 1) {
  return new Intl.NumberFormat(LOCALES[language] ?? 'en-GB', {
    maximumFractionDigits: digits,
    // Spanish leaves 4-digit numbers ungrouped by default; group them all.
    useGrouping: 'always',
  }).format(value);
}

// Connection status of the Configuration screen, and messages of the actions.
export const STATUS = {
  en: {
    noUrl: 'Enter the address of your receiver (dump1090-fa, readsb or tar1090) and save.',
    invalidUrl: 'The receiver address is not a valid URL, e.g. http://192.168.1.20:8080.',
    unreachable:
      'The receiver does not answer: check its address and that Gladys can reach it on your network.',
    notFound:
      'No aircraft.json at this address: give the full address of the file, ending in /data/aircraft.json.',
    http: ({ detail }) => `The receiver answers with an error (${detail}).`,
    invalid: 'This address does not serve the aircraft.json file of a decoder.',
    stale: 'The data of the receiver does not change any more: is the decoder still running?',
    noPosition:
      'Position unknown: give the decoder its location, or your house a location in Gladys. No distances meanwhile.',
    initFailed: 'Initialization failed, check the integration logs.',
    check: ({ aircraft, positioned, file }) =>
      `Receiver found (${file}): ${aircraft} aircraft, ${positioned} with a position.`,
    position: ({ source }) => `Position: ${source}.`,
    sourceReceiver: 'the decoder',
    sourceHouse: 'your house in Gladys',
  },
  fr: {
    noUrl:
      "Saisissez l'adresse de votre récepteur (dump1090-fa, readsb ou tar1090) et enregistrez.",
    invalidUrl:
      "L'adresse du récepteur n'est pas une URL valide, par exemple http://192.168.1.20:8080.",
    unreachable:
      'Le récepteur ne répond pas : vérifiez son adresse et que Gladys peut le joindre sur votre réseau.',
    notFound:
      "Aucun aircraft.json à cette adresse : donnez l'adresse complète du fichier, finissant par /data/aircraft.json.",
    http: ({ detail }) => `Le récepteur répond par une erreur (${detail}).`,
    invalid: "Cette adresse ne sert pas le fichier aircraft.json d'un décodeur.",
    stale: 'Les données du récepteur ne changent plus : le décodeur tourne-t-il toujours ?',
    noPosition:
      'Position inconnue : indiquez la position du décodeur, ou celle de votre maison dans Gladys. Pas de distances en attendant.',
    initFailed: "L'initialisation a échoué, consultez les logs de l'intégration.",
    check: ({ aircraft, positioned, file }) =>
      `Récepteur trouvé (${file}) : ${aircraft} avions, dont ${positioned} avec une position.`,
    position: ({ source }) => `Position : ${source}.`,
    sourceReceiver: 'celle du décodeur',
    sourceHouse: 'celle de votre maison dans Gladys',
  },
  de: {
    noUrl:
      'Gib die Adresse deines Empfängers (dump1090-fa, readsb oder tar1090) ein und speichere.',
    invalidUrl: 'Die Adresse des Empfängers ist keine gültige URL, z. B. http://192.168.1.20:8080.',
    unreachable:
      'Der Empfänger antwortet nicht: Prüfe seine Adresse und ob Gladys ihn in deinem Netzwerk erreicht.',
    notFound:
      'Keine aircraft.json unter dieser Adresse: Gib die vollständige Adresse der Datei an, endend auf /data/aircraft.json.',
    http: ({ detail }) => `Der Empfänger antwortet mit einem Fehler (${detail}).`,
    invalid: 'Diese Adresse liefert nicht die Datei aircraft.json eines Decoders.',
    stale: 'Die Daten des Empfängers ändern sich nicht mehr: Läuft der Decoder noch?',
    noPosition:
      'Position unbekannt: Gib dem Decoder seinen Standort oder deinem Haus einen Standort in Gladys. Bis dahin keine Entfernungen.',
    initFailed: 'Initialisierung fehlgeschlagen, sieh in die Logs der Integration.',
    check: ({ aircraft, positioned, file }) =>
      `Empfänger gefunden (${file}): ${aircraft} Flugzeuge, davon ${positioned} mit Position.`,
    position: ({ source }) => `Position: ${source}.`,
    sourceReceiver: 'die des Decoders',
    sourceHouse: 'die deines Hauses in Gladys',
  },
  es: {
    noUrl: 'Introduzca la dirección de su receptor (dump1090-fa, readsb o tar1090) y guarde.',
    invalidUrl:
      'La dirección del receptor no es una URL válida, por ejemplo http://192.168.1.20:8080.',
    unreachable:
      'El receptor no responde: compruebe su dirección y que Gladys puede alcanzarlo en su red.',
    notFound:
      'Ningún aircraft.json en esta dirección: indique la dirección completa del archivo, que termina en /data/aircraft.json.',
    http: ({ detail }) => `El receptor responde con un error (${detail}).`,
    invalid: 'Esta dirección no sirve el archivo aircraft.json de un decodificador.',
    stale: 'Los datos del receptor ya no cambian: ¿sigue funcionando el decodificador?',
    noPosition:
      'Posición desconocida: indique la ubicación del decodificador o la de su casa en Gladys. Sin distancias mientras tanto.',
    initFailed: 'La inicialización ha fallado, consulte los registros de la integración.',
    check: ({ aircraft, positioned, file }) =>
      `Receptor encontrado (${file}): ${aircraft} aviones, ${positioned} de ellos con posición.`,
    position: ({ source }) => `Posición: ${source}.`,
    sourceReceiver: 'la del decodificador',
    sourceHouse: 'la de su casa en Gladys',
  },
};

// Sentences about the aircraft (scene action, scene variables, widget).
export const PHRASES = {
  en: {
    aircraft: ({ label, km, altitude }) =>
      altitude === null ? `${label}, ${km} km away` : `${label}, ${km} km away at ${altitude} ft`,
    onGround: ({ label, km }) => `${label}, ${km} km away, on the ground`,
    noPosition: ({ label }) => `${label}, no position`,
    none: ({ radius }) => `No aircraft within ${radius} km.`,
    count: ({ count, radius }) =>
      count === 1 ? `1 aircraft within ${radius} km.` : `${count} aircraft within ${radius} km.`,
    nearest: ({ text }) => `Nearest: ${text}.`,
    noNearest: 'No aircraft with a position.',
  },
  fr: {
    aircraft: ({ label, km, altitude }) =>
      altitude === null ? `${label}, à ${km} km` : `${label}, à ${km} km et ${altitude} ft`,
    onGround: ({ label, km }) => `${label}, à ${km} km, au sol`,
    noPosition: ({ label }) => `${label}, sans position`,
    none: ({ radius }) => `Aucun avion à moins de ${radius} km.`,
    count: ({ count, radius }) =>
      count === 1 ? `1 avion à moins de ${radius} km.` : `${count} avions à moins de ${radius} km.`,
    nearest: ({ text }) => `Le plus proche : ${text}.`,
    noNearest: 'Aucun avion avec une position.',
  },
  de: {
    aircraft: ({ label, km, altitude }) =>
      altitude === null
        ? `${label}, ${km} km entfernt`
        : `${label}, ${km} km entfernt in ${altitude} ft`,
    onGround: ({ label, km }) => `${label}, ${km} km entfernt, am Boden`,
    noPosition: ({ label }) => `${label}, ohne Position`,
    none: ({ radius }) => `Kein Flugzeug im Umkreis von ${radius} km.`,
    count: ({ count, radius }) =>
      count === 1
        ? `1 Flugzeug im Umkreis von ${radius} km.`
        : `${count} Flugzeuge im Umkreis von ${radius} km.`,
    nearest: ({ text }) => `Das nächste: ${text}.`,
    noNearest: 'Kein Flugzeug mit Position.',
  },
  es: {
    aircraft: ({ label, km, altitude }) =>
      altitude === null ? `${label}, a ${km} km` : `${label}, a ${km} km y ${altitude} ft`,
    onGround: ({ label, km }) => `${label}, a ${km} km, en tierra`,
    noPosition: ({ label }) => `${label}, sin posición`,
    none: ({ radius }) => `Ningún avión a menos de ${radius} km.`,
    count: ({ count, radius }) =>
      count === 1
        ? `1 avión a menos de ${radius} km.`
        : `${count} aviones a menos de ${radius} km.`,
    nearest: ({ text }) => `El más cercano: ${text}.`,
    noNearest: 'Ningún avión con posición.',
  },
};

/** The multi-language object of one entry of a table ({ en, fr, de, es }). */
export function render(table, key, params = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => {
      const entry = table[language][key];
      return [language, typeof entry === 'function' ? entry(params) : entry];
    }),
  );
}

/** Several multi-language objects joined into one, sentence after sentence. */
export function join(...parts) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [language, parts.map((part) => part[language]).join(' ')]),
  );
}

/**
 * An action that failed: Gladys shows the message in red. The message is the
 * multi-language object (the core picks the language of the user).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** One aircraft in words: "AFR61AB, 4.2 km away at 3,500 ft". */
export function describe(aircraft, language) {
  const phrases = PHRASES[language] ?? PHRASES.en;
  const label = aircraft.label;
  if (aircraft.distanceKm === null) {
    return phrases.noPosition({ label });
  }
  const km = formatNumber(aircraft.distanceKm, language);
  if (aircraft.onGround) {
    return phrases.onGround({ label, km });
  }
  return phrases.aircraft({ label, km, altitude: altitudeText(aircraft, language) });
}

/** The altitude in feet, as text ("3,500"), or null when unknown. */
export function altitudeText(aircraft, language) {
  return aircraft.altitudeFt === null ? null : formatNumber(aircraft.altitudeFt, language, 0);
}

/** The sentence of the scene action: the aircraft in the radius and the nearest one. */
export function sentence({ inRadius, nearest }, radiusKm, language) {
  const phrases = PHRASES[language] ?? PHRASES.en;
  const radius = formatNumber(radiusKm, language);
  const head =
    inRadius.length === 0
      ? phrases.none({ radius })
      : phrases.count({ count: inRadius.length, radius });
  const tail = nearest ? phrases.nearest({ text: describe(nearest, language) }) : phrases.noNearest;
  return `${head} ${tail}`;
}
