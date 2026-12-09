// -----------------------------------------------------------------------------
// The configuration action `check_now` (test the receiver, from the
// Configuration screen) and the scene action `read_aircraft` (the aircraft
// around, as one sentence a scene can send by message or read aloud).
// A failure throws: Gladys shows it in red, and a scene logs it.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ActionFailure, STATUS, join, render, sentence } from './messages.js';

const logger = createLogger({ name: 'adsb-actions' });

export const SCENE_ACTION = 'read_aircraft';
export const CONFIG_ACTION = 'check_now';

const round1 = (value) => Math.round(value * 10) / 10;

/** Configuration action: reads the receiver now and says what it found. */
export async function checkNow(monitor) {
  await monitor.read();
  const snapshot = monitor.snapshot;
  logger.info(
    `Check requested: ${snapshot ? `${snapshot.tracked} aircraft` : (monitor.error?.code ?? 'no receiver')}`,
  );
  if (!snapshot) {
    throw new ActionFailure(monitor.problem() ?? render(STATUS, 'unreachable'));
  }
  const file = new URL(monitor.aircraftUrl).pathname;
  const found = render(STATUS, 'check', {
    aircraft: snapshot.tracked,
    positioned: snapshot.positioned,
    file,
  });
  if (!snapshot.position) {
    return join(found, render(STATUS, 'noPosition'));
  }
  const source = render(
    STATUS,
    snapshot.position.source === 'receiver' ? 'sourceReceiver' : 'sourceHouse',
  );
  const position = Object.fromEntries(
    Object.entries(source).map(([language, text]) => [
      language,
      STATUS[language].position({ source: text }),
    ]),
  );
  return join(found, position);
}

/** Scene action: outputs `text`, `count`, `nearest` and `nearest_distance_km`. */
export async function readAircraft(monitor) {
  const snapshot = await monitor.fresh();
  if (!snapshot) {
    throw new ActionFailure(monitor.problem() ?? render(STATUS, 'unreachable'));
  }
  if (!snapshot.position) {
    throw new ActionFailure(render(STATUS, 'noPosition'));
  }
  const language = monitor.config.language;
  const outputs = {
    text: sentence(snapshot, monitor.config.radiusKm, language),
    count: snapshot.inRadius.length,
    nearest: snapshot.nearest?.label ?? '',
  };
  if (snapshot.nearest) {
    outputs.nearest_distance_km = round1(snapshot.nearest.distanceKm);
  }
  return outputs;
}
