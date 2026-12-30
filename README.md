# Farm Tycoon

Ein 3D-Bauernhof-Spiel für den Browser, am Computer und auf dem Handy.

**Starten:** Repository herunterladen und `index.html` öffnen. Es muss nichts installiert werden, und das Spiel läuft auch ohne Internet.

## Was man tun kann

Du läufst mit deiner Bauernfigur über den Hof. Alles geschieht dort, wo du stehst.

- **Ernten:** durch reife Felder mit Weizen, Mais, Gerste, Hafer und Roggen laufen, die Ware landet im Korb
- **Tiere:** Hühnern, Kühen, Schafen und Schweinen Getreide bringen und Eier, Milch, Wolle oder Trüffel mitnehmen
- **Angeln:** am Steg auf den Biss warten, anschlagen, den Fisch halten. Die seltenen Arten brauchen eine bessere Angel
- **Hofladen:** Auslagen füllen, Kunden an der Kasse bedienen, Geld einsammeln, den Lieferwagen beladen
- **Neues Land:** Obstwiese, Ostweide und Südland dazukaufen, mit Äpfeln, Kürbissen, Ziegen, Honig, Sonnenblumen und Trauben. Danach gibt es ohne Ende weiteres Neuland: jeder Streifen bringt 6 Felder und 25 % höhere Preise
- **Mehr Kassen:** Mit jedem neuen Gebiet eröffnet eine weitere Kasse mit Kassierer, bis zu 6 Stück
- **Ausbauen:** auf gestrichelten Plätzen kurz stehen bleiben (Drüberlaufen kostet nichts), um Felder, Ställe, Ausrüstung und Personal zu kaufen

Der Spielstand liegt im Browser (`localStorage`). Wer sich mit dem [Games-Konto](https://github.com/froese-a/games#games-konto) anmeldet (Figur-Symbol oben rechts), hat ihn zusätzlich im Konto und auf jedem Gerät. Mit Personal läuft der Hof bis zu 8 Stunden weiter, wenn das Spiel zu ist.

## Bedienung

Nach 15 Sekunden ohne Bewegung oder Eingabe macht das Spiel Pause. Antippen oder Loslaufen setzt es fort.

Handy: mit dem Daumen ziehen, um zu laufen, oder auf eine Stelle tippen. Zwei Finger zoomen. Computer: `WASD`, Pfeiltasten oder gezogene Maus, Mausrad zum Zoomen, `E` zum Angeln, `H` für das Hofbuch.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/sim.js` | Spielregeln, Lageplan, Preise, Zeiten, Ziele (hier lässt sich die Balance ändern) |
| `js/models.js`, `js/world.js` | 3D-Modelle, Hof, Kamera, Licht, Wetter |
| `js/player.js` | Spielfigur, Laufen, Hindernisse |
| `js/crowd.js` | Ware, Kunden, Personal, Bauplätze |
| `js/ui.js`, `js/fishing.js` | Anzeigen, Fenster, Eingaben, Angeln |
| `js/icons.js`, `js/sound.js` | Symbole und Klänge |
| `js/main.js` | Start, Speichern, Zeitschleife |

Tests der Spielregeln: `npm test` (Node 22)

Verwendet [three.js](https://threejs.org) 0.188 (MIT) sowie die Schriften Paytone One und Nunito (OFL), alle im Repository enthalten.
