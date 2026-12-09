# ADS-B receiver for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for your own ADS-B
receiver: it reads the `aircraft.json` of dump1090-fa, readsb or tar1090 on your network and
brings the aircraft you hear into Gladys. No account, no cloud.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) ·
[Español](docs/es.md).

Tested against a real readsb (in a container) fed with synthetic ADS-B frames, not yet with a real
antenna: **feedback welcome** on the Gladys forum.

## Features

- **ADS-B receiver** device: aircraft tracked, aircraft with a position, messages per second,
  distance of the farthest aircraft.
- **Nearby aircraft** device: aircraft within the alert radius, distance, altitude and callsign of
  the nearest one, below an optional altitude ceiling.
- Scene triggers: **aircraft in the radius** (once per pass, filtered by kind: airplane,
  helicopter…) and **watched aircraft heard** (callsigns, registrations, ICAO addresses, `SAMU*`
  prefixes).
- Scene action **read the aircraft around**: one sentence, the count, the nearest aircraft.
- Dashboard widget: the aircraft nearby, nearest first, emergency squawks in red.
- Auto-detection of the decoder's path, receiver position from its `receiver.json` (else the house
  of Gladys), detection of a stopped decoder, texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1 or later.
- An ADS-B receiver running dump1090-fa (PiAware), readsb, tar1090 (adsb.im, ultrafeeder…) or
  dump1090-mutability, with its web map reachable from the Gladys machine.

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-adsb`. Then enter the address of your receiver's map in the
configuration, save, and create the two devices in the **Discover** tab.

## How it works

```
index.js            SDK wiring only
src/app.js          registers the handlers, starts the monitor
src/monitor.js      reads the receiver on a timer, states, triggers, status
src/adsb.js         aircraft.json / receiver.json client, path auto-detection, parsing
src/device.js       the two devices and their features
src/actions.js      "Test the receiver" and the scene action
src/widgets.js      the dashboard widget
src/messages.js     texts in four languages
```

The devices are published with `should_poll: false`: the container reads the receiver every 5 to
60 seconds (setting) and only sends the values that changed, with a heartbeat every 12 hours.

## Limitations

- Only what your receiver hears: an aircraft without an ADS-B transponder, or hidden by the
  terrain, is not seen. MLAT positions count when the decoder has them.
- The distance is the horizontal distance from the receiver.
- The registration and the type of an aircraft are only known when the decoder has an aircraft
  database (tar1090, readsb with `--db-file`).
- Not for navigation or safety.
- See also [gladys-aircraft](https://github.com/LM1LC3N7/gladys-aircraft), which follows the
  aircraft over your home from online aggregators (and can read a receiver too); this integration
  is about your own receiver: its health, its range, and a watch list.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the SDK's fake Gladys and a fake receiver serving the files of
`test/fixtures/`: two `aircraft.json` and a `receiver.json` written by a real readsb 3.16, and a
dump1090-fa file written after its documented format. Never the network.

## Credits

- File format: [readsb](https://github.com/wiedehopf/readsb) by wiedehopf (`README-json.md`),
  [tar1090](https://github.com/wiedehopf/tar1090), and FlightAware
  [dump1090](https://github.com/flightaware/dump1090) (`README-json.md`).
- Cover: the airliner marker and the altitude colours of tar1090 (GPL), drawn large.
- Test receiver: the [docker-adsb-ultrafeeder](https://github.com/sdr-enthusiasts/docker-adsb-ultrafeeder)
  image of the SDR Enthusiasts.
- Built on the [Gladys integration SDK](https://github.com/GladysAssistant/integration-sdk-js) and
  the official JavaScript template.
- Not affiliated with FlightAware, ADS-B Exchange or the authors of readsb, dump1090 and tar1090.

## License

[Apache 2.0](LICENSE).
