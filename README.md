# Farm Tycoon

Ein 3D-Bauernhof-Spiel für den Browser, am Computer und auf dem Handy.

**Starten:** Repository herunterladen und `index.html` öffnen. Es muss nichts installiert werden, und das Spiel läuft auch ohne Internet.

## Was man tun kann

- **Getreide:** Mais, Weizen, Gerste, Hafer und Roggen säen und ernten, auf bis zu 9 Feldern
- **Tiere:** Hühner, Kühe, Schafe und Schweine füttern. Jede Art frisst ein anderes Getreide und liefert Eier, Milch, Wolle oder Trüffel
- **Angeln:** auf den Biss warten, anschlagen, den Fisch halten. Sechs Arten, die seltenen brauchen eine bessere Angel
- **Handel:** schwankende Marktpreise und Kundenaufträge
- **Ausbau:** Silo, Angel, Bewässerung, Traktor und Stallhilfe, bis der Hof von selbst läuft
- Dazu 19 Ziele, Stufen, Regen, Tag und Nacht

Der Spielstand liegt im Browser (`localStorage`). Der Hof arbeitet bis zu 8 Stunden weiter, wenn das Spiel zu ist.

## Bedienung

Tippen oder klicken zum Säen, Ernten, Füttern und Sammeln. Ziehen verschiebt den Hof, zwei Finger oder Mausrad zoomen. Tastatur: `1` bis `5` wählen Saatgut, Pfeile verschieben, `+` und `-` zoomen, Leertaste beim Angeln, `Esc` schließt.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/sim.js` | Spielregeln, Preise, Zeiten, Ziele (hier lässt sich die Balance ändern) |
| `js/models.js`, `js/world.js` | 3D-Modelle, Hof, Kamera, Licht, Wetter |
| `js/ui.js`, `js/fishing.js` | Anzeigen, Fenster, Eingaben, Angeln |
| `js/icons.js`, `js/sound.js` | Symbole und Klänge |
| `js/main.js` | Start, Speichern, Zeitschleife |

Tests der Spielregeln: `npm test` (Node 22)

Verwendet [three.js](https://threejs.org) 0.188 (MIT) sowie die Schriften Paytone One und Nunito (OFL), alle im Repository enthalten.
