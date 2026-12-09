# Test fixtures

- `gladys-feature-table.json`: the category/type couples, units and poll
  frequencies the Gladys core knows (see its `source` field).
- `readsb/`: `aircraft.json` read twice, 11 seconds apart, and
  `receiver.json`, served by a real readsb 3.16 (the
  `sdr-enthusiasts/docker-adsb-ultrafeeder` image, tar1090 web server) fed
  with synthetic ADS-B frames (identification, CPR positions, velocity) around
  a receiver set at the public coordinates of Toulouse city centre. The ICAO
  addresses and callsigns are invented.
- `dump1090-fa/`: an `aircraft.json` written by hand after the format FlightAware
  documents (`dump1090` `README-json.md`), with the cases the recorded file does
  not hold: an aircraft on the ground, an emergency squawk, MLAT and TIS-B
  positions, a position older than a minute, an aircraft heard more than a
  minute ago, a Mode S only aircraft; and a `receiver.json` rounded to two
  decimals, as dump1090-fa writes it. Invented addresses and callsigns.
