# Inselreich

3D-Aufbau-Strategiespiel für den Browser. `index.html` öffnen genügt, es gibt keinen Bauschritt und keine fremden Bibliotheken, Bilder oder Klänge.

- `js/data.js` Waren, Gebäude, Stufen, Schwierigkeit (alle Zahlen zum Austarieren)
- `js/world.js` erzeugt die acht Inseln, `js/sim.js` und `js/nachbarn.js` die Simulation, `js/kampagne.js` die Aufträge
- `js/engine.js` WebGL2, `js/modelle.js` und `js/symbole.js` Modelle und Symbole, `js/szene.js` Darstellung, `js/ton.js` Musik und Geräusche
- `js/ui.js` Oberfläche, `js/main.js` Eingaben, Zeit, Speichern

Prüfungen: `node test/world.mjs`, `node test/platz.mjs`, `node test/serie.mjs 4 normal 160 1` (Testspieler vom Dorf bis zu den Adligen), mit Playwright `node test/spiel1.mjs handy`, `test/spiel2.mjs` (braucht Stände aus `test/stand.mjs`), `test/gesten.mjs`, `test/last.mjs`, `test/ton.mjs`, `test/robust.mjs echt|grafik|speicher`.
