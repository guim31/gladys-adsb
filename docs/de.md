# ADS-B-Empfänger

Holt die Flugzeuge, die dein eigener ADS-B-Empfänger hört, in Gladys: wie
viele Flugzeuge er verfolgt, wie weit er reicht, die Flugzeuge in der Nähe
deines Hauses, einen Szenen-Auslöser, wenn eines in deinen Alarmradius fliegt
oder ein beobachtetes Flugzeug auftaucht, und ein Dashboard-Widget.

Die Integration liest die Datei `aircraft.json`, die alle gängigen Decoder
schreiben: dump1090-fa (FlightAware PiAware), readsb und tar1090 (adsb.im,
ultrafeeder, Feeder-Images von ADSB.lol und ADS-B Exchange),
dump1090-mutability. Alles bleibt in deinem Netzwerk: kein Konto, kein
Cloud-Dienst.

Getestet mit einem echten readsb, gespeist mit synthetischen Testtelegrammen,
noch nicht mit einer echten Antenne: Rückmeldungen willkommen im Forum.

## Was du bekommst

- Ein Gerät **ADS-B-Empfänger**: verfolgte Flugzeuge, Flugzeuge mit Position,
  Nachrichten pro Sekunde und die Entfernung des entferntesten Flugzeugs, das
  gerade empfangen wird.
- Ein Gerät **Flugzeuge in der Nähe**: die Zahl der Flugzeuge in deinem
  Alarmradius sowie Entfernung, Höhe und Rufzeichen des nächsten Flugzeugs.
- Zwei Szenen-Auslöser: Ein Flugzeug fliegt in den Alarmradius; ein Flugzeug
  deiner Beobachtungsliste wird empfangen.
- Eine Szenen-Aktion, die die Flugzeuge in der Nähe in einem Satz
  zusammenfasst, zum Senden per Nachricht oder zum Vorlesen.
- Ein Dashboard-Widget mit den Flugzeugen in der Nähe, das nächste zuerst.

## Voraussetzungen

- Gladys Assistant 5.1 oder neuer.
- Ein funktionierender ADS-B-Empfänger (zum Beispiel ein RTL-SDR-Stick und
  eine Antenne) mit einem der obigen Decoder, dessen Webkarte vom
  Gladys-Rechner aus erreichbar ist. Öffne die Karte zuerst in einem Browser:
  Siehst du dort die Flugzeuge, kann die Integration sie lesen.

## Konfiguration

### Einstellungen

| Einstellung            | Standard    | Bedeutung                                                                                                                                       |
| ---------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Adresse des Empfängers | —           | Die Adresse deiner Kartenseite (`http://192.168.1.20:8080`, `http://piaware.local/skyaware`) oder die vollständige Adresse der `aircraft.json`. |
| Alarmradius            | 10 km       | Die als nah gezählten Flugzeuge und der Radius des Auslösers.                                                                                   |
| Maximale Höhe          | Ohne Grenze | Höher fliegende Flugzeuge werden vom Gerät der nahen Flugzeuge, vom Auslöser und vom Widget ignoriert.                                          |
| Lesen alle             | 10 s        | Wie oft der Empfänger gelesen wird. Nur geänderte Werte gehen an Gladys.                                                                        |
| Beobachtete Flugzeuge  | leer        | Rufzeichen, Kennzeichen oder ICAO-Adressen, durch Kommas getrennt. `SAMU*` passt auf alle Rufzeichen, die mit SAMU beginnen.                    |
| Sprache der Texte      | Französisch | Namen der Funktionen (bei ihrer Erstellung) und Texte für die Szenen.                                                                           |

Speichere, prüfe den Status oben auf der Seite und lege dann die zwei Geräte
im Tab **Entdecken** an. Die Schaltfläche **Empfänger testen** liest den
Empfänger sofort und sagt, was sie gefunden hat.

### Die Adresse des Empfängers

Unter der angegebenen Adresse probiert die Integration die Pfade der Decoder:
`data/aircraft.json` (readsb, tar1090, dump1090-fa auf Port 8080),
`tar1090/data/aircraft.json`, `skyaware/data/aircraft.json`,
`dump1090-fa/data/aircraft.json` und `dump1090/data/aircraft.json`. Antwortet
keiner, gib die vollständige Adresse der Datei an.

Die Integration läuft in einem eigenen Container: `localhost` ist der
Container selbst, nicht der Gladys-Rechner. Verwende die Netzwerkadresse des
Empfängers, auch wenn er auf demselben Rechner wie Gladys läuft. Eine durch
Passwort geschützte Karte funktioniert mit `http://benutzer:passwort@adresse`:
Das Passwort geht in einem Header mit und landet nie in den Logs; in der Konfiguration der Integration bleibt es sichtbar.

Die Entfernungen werden ab der Position gemessen, die der Decoder in seine
`receiver.json` schreibt (gesetzt, als du seinen Standort konfiguriert hast),
sonst ab deinem Haus in Gladys (dafür fragt die Integration nach dem Zugriff
auf den Standort). Ohne beides werden nur die Zähler des Empfängers
veröffentlicht.

## Geräte

**ADS-B-Empfänger**

| Funktion                | Bedeutung                                                    |
| ----------------------- | ------------------------------------------------------------ |
| Verfolgte Flugzeuge     | In der letzten Minute empfangene Flugzeuge.                  |
| Flugzeuge mit Position  | Davon jene, die in der letzten Minute eine Position sandten. |
| Nachrichten pro Sekunde | Dekodierte Nachrichten pro Sekunde (ab dem zweiten Lesen).   |
| Entferntestes Flugzeug  | Entfernung des entferntesten Flugzeugs mit Position, in km.  |

**Flugzeuge in der Nähe** (unter der maximalen Höhe)

| Funktion                          | Bedeutung                                               |
| --------------------------------- | ------------------------------------------------------- |
| Flugzeuge im Radius               | Flugzeuge im Alarmradius.                               |
| Entfernung des nächsten Flugzeugs | Horizontale Entfernung des nächsten Flugzeugs, in km.   |
| Höhe des nächsten Flugzeugs       | Barometrische Höhe (sonst GPS), in Fuß; 0 am Boden.     |
| Nächstes Flugzeug                 | Sein Rufzeichen, sonst Kennzeichen, sonst ICAO-Adresse. |

Hat kein Flugzeug eine Position, zeigt „Nächstes Flugzeug“ „Keines“, und
Entfernung und Höhe behalten ihren letzten Wert; ebenso die Höhe, wenn das nächste Flugzeug keine sendet. Die Werte des nächsten
Flugzeugs ändern sich bei jedem Lesen: Der Verlauf speichert sie nicht.

## Dashboard-Widget

**Flugzeuge in der Nähe**: die Zahl der Flugzeuge im Alarmradius, dann bis zu
8 Flugzeuge, das nächste zuerst, mit Entfernung, Höhe, Geschwindigkeit und
Typ. Ein Notfall-Squawk (7500, 7600, 7700) erscheint rot. Tippe auf ein
Flugzeug für seine Details und einen Link zur ADS-B-Exchange-Karte.
Einstellungen: die Flugzeuge im Radius oder die nächsten in jeder Entfernung
anzeigen, und die Zeile des Empfängers zeigen oder ausblenden.

## Szenen-Auslöser

**ADS-B: Flugzeug im Radius**: Ein Flugzeug fliegt in den Alarmradius, unter
der maximalen Höhe. Einmal pro Überflug: Dasselbe Flugzeug löst erst nach zwei
Minuten außerhalb des Radius wieder aus. Filter: die Art des Luftfahrzeugs
(Flugzeug, Hubschrauber, andere, unbekannt).

**ADS-B: beobachtetes Flugzeug empfangen**: Der Empfänger hört ein Flugzeug
der Beobachtungsliste, in jeder Entfernung, auch ohne Position. Erneut nach
10 Minuten ohne es. Filter: der Eintrag der Liste, wie in der Konfiguration,
in Großbuchstaben.

Variablen beider: Flugzeug, Rufzeichen, Kennzeichen, Typ, ICAO-Adresse, Art,
Entfernung (km), Höhe (ft), Geschwindigkeit über Grund (km/h),
Zusammenfassung; dazu „in der Beobachtungsliste“ oder der Eintrag der Liste.
Kennzeichen und Typ sind nur bekannt, wenn der Decoder eine
Flugzeugdatenbank hat (tar1090, readsb).

Flugzeuge, die beim Start der Integration oder beim Speichern der
Konfiguration schon da sind, lösen nichts aus.

## Szenen-Aktion

**ADS-B: Flugzeuge in der Nähe lesen** liefert `text` („3 Flugzeuge im
Umkreis von 10 km. Das nächste: AFR61AB, 3,6 km entfernt in 3.500 ft.“),
`count`, `nearest` und `nearest_distance_km`. Die Aktion schlägt mit dem Grund fehl,
wenn der Empfänger nicht antwortet oder seine Position unbekannt ist.

## Szenen-Beispiele

- Ein Hubschrauber fliegt unter 1.000 ft in den Radius → „{{triggerEvent.data.summary}}“
  per Telegram senden.
- Ein beobachtetes Rufzeichen `SAMU*` wird empfangen → eine Lampe einschalten.
- Jeden Morgen → die Flugzeuge in der Nähe lesen und den Text senden.
- „Nachrichten pro Sekunde“ 10 Minuten lang bei 0 → schau nach deinem
  Empfänger.

## Daten, Privatsphäre und Last

Die Integration spricht nur mit deinem Empfänger, in deinem Netzwerk. Bei
jedem Lesen holt sie eine kleine JSON-Datei; der Decoder schreibt sie
ohnehin jede Sekunde. Auf der Festplatte speichert sie nichts, und sie schreibt nie
Koordinaten oder Passwörter in ihre Logs. Der ADS-B-Exchange-Link des Widgets
öffnet sich nur, wenn du ihn antippst.

Bei jedem Lesen gehen nur die geänderten Werte an Gladys: etwa 5 bis 10
Zustände pro Lesen, weit unter den 300 pro Minute, die Gladys annimmt.

## Fehlerbehebung

- **„Der Empfänger antwortet nicht“**: Öffne die Adresse in einem Browser auf
  einem anderen Gerät; prüfe, dass es nicht `localhost` ist; prüfe den Port.
- **„Keine aircraft.json unter dieser Adresse“**: Gib die vollständige
  Adresse der Datei an, z. B. `http://192.168.1.20/tar1090/data/aircraft.json`.
- **„Die Daten des Empfängers ändern sich nicht mehr“**: Der Webserver
  antwortet, aber der Decoder ist gestoppt (USB-Stick abgezogen, Dienst aus).
- **„Position unbekannt“**: Gib dem Decoder seinen Standort, oder deinem Haus
  einen Standort in Gladys (Einstellungen, Häuser).
- Starte die Integration mit `LOG_LEVEL=debug`, um jedes Lesen zu sehen.

## Grenzen

- Nur die ADS-B- und MLAT-Positionen, die dein Empfänger hört: Ein Flugzeug
  ohne Transponder oder hinter dem Gelände wird nicht gesehen.
- Die Entfernung wird am Boden gemessen, nicht bis zum Flugzeug am Himmel.
- Nicht für die Navigation oder die Sicherheit: Ein Alarm kann spät oder gar
  nicht kommen.
- Nicht mit FlightAware verbunden, auch nicht mit ADS-B Exchange oder den
  Autoren von readsb, dump1090 und tar1090.
