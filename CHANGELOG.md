# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-09

### Added

- An "ADS-B receiver" device: aircraft tracked, aircraft with a position,
  messages per second and distance of the farthest aircraft, read from the
  `aircraft.json` of dump1090-fa, readsb or tar1090 on your network.
- A "Nearby aircraft" device: aircraft within the alert radius, and distance,
  altitude and callsign of the nearest one, below an optional altitude ceiling.
- Scene triggers "aircraft in the radius" (once per pass, filtered by kind of
  aircraft) and "watched aircraft heard" (callsigns, registrations, ICAO
  addresses, prefixes).
- A scene action that reads the aircraft around in one sentence.
- A dashboard widget listing the aircraft nearby, emergency squawks in red.
- Auto-detection of the decoder's path, the position of the receiver from its
  `receiver.json` or the house of Gladys, a "Test the receiver" button, and a
  status that tells a receiver that does not answer from a stopped decoder.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-adsb/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-adsb/releases/tag/v1.0.0
