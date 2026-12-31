/* Inselreich – Spieldaten: Waren, Gebäude, Bewohnerstufen, Schwierigkeitsgrade.
   Alle Zeiten in Spielsekunden, alle Raten pro Minute. */
(function () {
'use strict';
const IR = (globalThis.IR = globalThis.IR || {});

// name, Farbe (für Bündel, Diagramme), Grundpreis
const GOODS = {
  holz:      { name: 'Holz',         col: '#a9713f', price: 8 },
  stein:     { name: 'Stein',        col: '#9aa0a3', price: 12 },
  ton:       { name: 'Ton',          col: '#b8714e', price: 8 },
  ziegel:    { name: 'Ziegel',       col: '#c9553a', price: 16 },
  werkzeug:  { name: 'Werkzeug',     col: '#6f8596', price: 42 },
  fisch:     { name: 'Fisch',        col: '#5fa8c4', price: 7 },
  wolle:     { name: 'Wolle',        col: '#efe6d2', price: 11 },
  kleidung:  { name: 'Kleidung',     col: '#4f7fb5', price: 22 },
  weizen:    { name: 'Weizen',       col: '#e3b94a', price: 9 },
  mehl:      { name: 'Mehl',         col: '#f3ead6', price: 13 },
  brot:      { name: 'Brot',         col: '#c98a43', price: 20 },
  hopfen:    { name: 'Hopfen',       col: '#8fb548', price: 11 },
  bier:      { name: 'Bier',         col: '#e0a02f', price: 24 },
  kohle:     { name: 'Kohle',        col: '#45403f', price: 18 },
  erz:       { name: 'Erz',          col: '#8a5a4a', price: 15 },
  eisen:     { name: 'Eisen',        col: '#8d99a5', price: 30 },
  milch:     { name: 'Milch',        col: '#f7f5ee', price: 11 },
  kaese:     { name: 'Käse',         col: '#f0c443', price: 25 },
  gewuerze:  { name: 'Gewürze',      col: '#d8622a', price: 32 },
  trauben:   { name: 'Trauben',      col: '#7c4a94', price: 14 },
  wein:      { name: 'Wein',         col: '#94284a', price: 36 },
  golderz:   { name: 'Golderz',      col: '#d9a520', price: 34 },
  schmuck:   { name: 'Schmuck',      col: '#f2cf4e', price: 90 },
  seide:     { name: 'Seide',        col: '#e9b8d4', price: 26 },
  gewaender: { name: 'Festgewänder', col: '#b0479a', price: 72 },
};

// needs: Ware -> Verbrauch je 10 Bewohner und Minute; serv: benötigte Einrichtungen
const TIERS = [
  { id: 'fischer', name: 'Fischer', one: 'Fischer', cap: 8, tax: 15, work: .5, col: '#4f8fa8',
    needs: { fisch: .6, kleidung: .22 }, serv: ['markt'], main: 'fisch',
    up: { holz: 3, ziegel: 3 } },
  { id: 'handwerker', name: 'Handwerker', one: 'Handwerker', cap: 12, tax: 22, work: .45, col: '#c97b3a',
    needs: { fisch: .4, brot: .4, kleidung: .28, bier: .3 }, serv: ['markt', 'kapelle', 'wirtshaus'], main: 'brot',
    up: { ziegel: 5, stein: 3, werkzeug: 2 } },
  { id: 'kaufleute', name: 'Kaufleute', one: 'Kaufmann', cap: 16, tax: 28, work: .3, col: '#7a5ba6',
    needs: { brot: .45, kleidung: .32, bier: .35, kaese: .3, gewuerze: .2 }, serv: ['markt', 'kapelle', 'wirtshaus', 'schule'], main: 'brot',
    up: { ziegel: 8, stein: 6, werkzeug: 4 } },
  { id: 'adlige', name: 'Adlige', one: 'Adliger', cap: 20, tax: 46, work: .1, col: '#c23b5a',
    needs: { brot: .4, kaese: .35, gewuerze: .22, wein: .35, schmuck: .12, gewaender: .16 }, serv: ['markt', 'kapelle', 'schule', 'theater'], main: 'brot',
    up: null },
];

const CATS = [
  { id: 'wohnen', name: 'Wohnen' },
  { id: 'nahrung', name: 'Nahrung' },
  { id: 'rohstoff', name: 'Rohstoffe' },
  { id: 'handwerk', name: 'Handwerk' },
  { id: 'dienst', name: 'Öffentlich' },
  { id: 'hafen', name: 'Hafen & Schutz' },
  { id: 'deko', name: 'Schmuck' },
];

/* s Größe, cost Baukosten (g = Taler), up Unterhalt/min, w Arbeiter, out/in/time Produktion,
   fert Fruchtbarkeit, dep Vorkommen, coast Küste, un Freischaltung [Stufe, Bewohner ab dieser Stufe] */
const B = {
  weg:        { name: 'Weg', cat: 'wohnen', s: 1, cost: { g: 2 }, up: 0, w: 0, un: [0, 0], desc: 'Verbindet Häuser und Betriebe mit Kontor und Lagerhaus. Ohne Weg läuft nichts.' },
  haus:       { name: 'Wohnhaus', cat: 'wohnen', s: 2, cost: { g: 30, holz: 4 }, up: 0, w: 0, un: [0, 0], desc: 'Hier ziehen Fischer ein. Sind alle Wünsche erfüllt und Baustoffe da, steigt das Haus eine Stufe auf.' },
  fischer:    { name: 'Fischerhütte', cat: 'nahrung', s: 2, cost: { g: 80, holz: 5 }, up: 4, w: 2, out: 'fisch', time: 11, coast: 1, un: [0, 0], desc: 'Fängt Fisch. Muss an der Küste stehen.' },
  holz:       { name: 'Holzfäller', cat: 'rohstoff', s: 2, cost: { g: 60, holz: 3 }, up: 3, w: 2, out: 'holz', time: 11, rad: 6, trees: 1, un: [0, 0], desc: 'Schlägt Holz und pflanzt junge Bäume nach. Braucht Wald in der Nähe.' },
  markt:      { name: 'Marktplatz', cat: 'dienst', s: 3, cost: { g: 140, holz: 8 }, up: 7, w: 2, rad: 15, serv: 'markt', un: [0, 0], desc: 'Versorgt die Häuser im Umkreis. Hier kannst du auch Feste feiern.' },
  schaeferei: { name: 'Schäferei', cat: 'handwerk', s: 3, cost: { g: 100, holz: 5 }, up: 4, w: 2, out: 'wolle', time: 18, un: [0, 20], desc: 'Schafe auf der Weide liefern Wolle.' },
  weberei:    { name: 'Weberei', cat: 'handwerk', s: 2, cost: { g: 150, holz: 8 }, up: 6, w: 3, in: { wolle: 1 }, out: 'kleidung', time: 10, un: [0, 20], desc: 'Webt aus Wolle warme Kleidung. Eine Weberei verarbeitet die Wolle von zwei Schäfereien.' },
  brunnen:    { name: 'Brunnen', cat: 'dienst', s: 1, cost: { g: 40, holz: 2 }, up: 1, w: 0, rad: 9, un: [0, 20], desc: 'Mit Eimerketten wird Feuer im Umkreis schnell gelöscht.' },
  lager:      { name: 'Lagerhaus', cat: 'hafen', s: 2, cost: { g: 120, holz: 10 }, up: 4, w: 2, store: 40, un: [0, 30], desc: 'Kürzere Wege für die Träger und Platz für 40 Einheiten mehr von jeder Ware.' },
  steinbruch: { name: 'Steinbruch', cat: 'rohstoff', s: 3, cost: { g: 120, holz: 8 }, up: 5, w: 3, out: 'stein', time: 15, dep: 'stein', un: [0, 30], desc: 'Bricht Stein auf einem Steinvorkommen.' },
  tongrube:   { name: 'Tongrube', cat: 'rohstoff', s: 3, cost: { g: 100, holz: 6 }, up: 5, w: 3, out: 'ton', time: 12, dep: 'ton', un: [0, 40], desc: 'Gräbt Ton auf einem Tonvorkommen.' },
  ziegelei:   { name: 'Ziegelei', cat: 'handwerk', s: 2, cost: { g: 150, holz: 10 }, up: 6, w: 3, in: { ton: 1 }, out: 'ziegel', time: 12, un: [0, 40], desc: 'Brennt Ton zu Ziegeln. Ziegel braucht man für den Aufstieg zu Handwerkern.' },
  weizen:     { name: 'Weizenfarm', cat: 'nahrung', s: 3, cost: { g: 110, holz: 6 }, up: 5, w: 2, out: 'weizen', time: 14, fert: 'weizen', farm: 1, un: [1, 1], desc: 'Baut Weizen an. Die Insel muss dafür fruchtbar sein.' },
  muehle:     { name: 'Windmühle', cat: 'nahrung', s: 2, cost: { g: 180, holz: 8, ziegel: 4 }, up: 7, w: 2, in: { weizen: 1 }, out: 'mehl', time: 7, un: [1, 1], desc: 'Mahlt Weizen zu Mehl. Eine Mühle schafft zwei Weizenfarmen.' },
  baeckerei:  { name: 'Bäckerei', cat: 'nahrung', s: 2, cost: { g: 160, holz: 6, ziegel: 4 }, up: 7, w: 3, in: { mehl: 1 }, out: 'brot', time: 14, un: [1, 1], desc: 'Backt aus Mehl duftendes Brot. Zwei Bäckereien lasten eine Mühle aus.' },
  kapelle:    { name: 'Kapelle', cat: 'dienst', s: 3, cost: { g: 350, holz: 8, ziegel: 10, stein: 6 }, up: 12, w: 1, rad: 17, serv: 'kapelle', un: [1, 1], desc: 'Handwerker und alle höheren Stufen wünschen sich eine Kapelle in der Nähe.' },
  hopfen:     { name: 'Hopfenfarm', cat: 'nahrung', s: 3, cost: { g: 130, holz: 8 }, up: 6, w: 2, out: 'hopfen', time: 14, fert: 'hopfen', farm: 1, un: [1, 24], desc: 'Baut Hopfen an. Wächst nur auf manchen Inseln.' },
  brauerei:   { name: 'Brauerei', cat: 'nahrung', s: 2, cost: { g: 240, holz: 8, ziegel: 8 }, up: 9, w: 3, in: { hopfen: 1 }, out: 'bier', time: 12, un: [1, 24], desc: 'Braut Bier aus Hopfen.' },
  wirtshaus:  { name: 'Wirtshaus', cat: 'dienst', s: 2, cost: { g: 280, holz: 10, ziegel: 10 }, up: 12, w: 3, rad: 15, serv: 'wirtshaus', un: [1, 24], desc: 'Hier treffen sich Handwerker und Kaufleute am Abend.' },
  koehler:    { name: 'Köhlerei', cat: 'rohstoff', s: 2, cost: { g: 110, holz: 8 }, up: 5, w: 2, in: { holz: 1 }, out: 'kohle', time: 18, un: [1, 24], desc: 'Macht aus Holz Kohle für Schmelze und Goldschmied.' },
  erzmine:    { name: 'Erzmine', cat: 'rohstoff', s: 3, cost: { g: 240, holz: 12, ziegel: 6 }, up: 10, w: 4, out: 'erz', time: 18, dep: 'erz', un: [1, 24], desc: 'Fördert Erz auf einem Erzvorkommen.' },
  schmelze:   { name: 'Eisenschmelze', cat: 'handwerk', s: 2, cost: { g: 240, ziegel: 10, stein: 6 }, up: 9, w: 3, in: { erz: 1, kohle: 1 }, out: 'eisen', time: 18, un: [1, 24], desc: 'Schmilzt Erz mit Kohle zu Eisen.' },
  werkzeug:   { name: 'Werkzeugschmiede', cat: 'handwerk', s: 2, cost: { g: 240, holz: 8, ziegel: 8 }, up: 9, w: 3, in: { eisen: 1 }, out: 'werkzeug', time: 18, un: [1, 24], desc: 'Schmiedet aus Eisen Werkzeug für große Gebäude und den Aufstieg zu Kaufleuten.' },
  werft:      { name: 'Werft', cat: 'hafen', s: 3, cost: { g: 350, holz: 20, ziegel: 8 }, up: 12, w: 4, coast: 1, un: [1, 12], desc: 'Baut neue Schiffe und rüstet sie mit Kanonen aus. Muss an der Küste stehen.' },
  wachturm:   { name: 'Wachturm', cat: 'hafen', s: 2, cost: { g: 250, stein: 12, ziegel: 6 }, up: 9, w: 2, guard: 26, rad: 26, un: [1, 12], desc: 'Vertreibt Piraten, die dieser Küste zu nahe kommen.' },
  milchhof:   { name: 'Milchhof', cat: 'nahrung', s: 3, cost: { g: 180, holz: 8, ziegel: 4 }, up: 8, w: 2, out: 'milch', time: 18, un: [2, 1], desc: 'Kühe auf saftigen Wiesen geben Milch.' },
  kaeserei:   { name: 'Käserei', cat: 'nahrung', s: 2, cost: { g: 260, ziegel: 8, werkzeug: 2 }, up: 11, w: 3, in: { milch: 1 }, out: 'kaese', time: 9, un: [2, 1], desc: 'Lässt Milch zu Käse reifen. Schafft die Milch von zwei Höfen.' },
  schule:     { name: 'Schule', cat: 'dienst', s: 3, cost: { g: 500, holz: 12, ziegel: 16, werkzeug: 4 }, up: 18, w: 3, rad: 17, serv: 'schule', un: [2, 1], desc: 'Kaufleute und Adlige wollen, dass ihre Kinder lesen lernen.' },
  gewuerz:    { name: 'Gewürzgarten', cat: 'nahrung', s: 3, cost: { g: 220, holz: 10, werkzeug: 1 }, up: 10, w: 3, out: 'gewuerze', time: 18, fert: 'gewuerze', farm: 1, un: [2, 1], desc: 'Safran, Pfeffer und Zimt. Wächst nur auf warmen Inseln.' },
  weinberg:   { name: 'Weinberg', cat: 'nahrung', s: 3, cost: { g: 240, holz: 12, werkzeug: 2 }, up: 11, w: 3, out: 'trauben', time: 18, fert: 'trauben', farm: 1, un: [2, 40], desc: 'Sonnige Rebstöcke voller Trauben.' },
  kelterei:   { name: 'Kelterei', cat: 'nahrung', s: 2, cost: { g: 320, holz: 10, ziegel: 12, werkzeug: 3 }, up: 14, w: 3, in: { trauben: 1 }, out: 'wein', time: 9, un: [2, 40], desc: 'Presst Trauben zu Wein für die Adligen.' },
  goldmine:   { name: 'Goldmine', cat: 'rohstoff', s: 3, cost: { g: 500, holz: 15, ziegel: 12, werkzeug: 5 }, up: 18, w: 5, out: 'golderz', time: 24, dep: 'golderz', un: [3, 1], desc: 'Schürft Golderz auf einem Goldvorkommen.' },
  goldschmied:{ name: 'Goldschmied', cat: 'handwerk', s: 2, cost: { g: 500, ziegel: 15, stein: 10, werkzeug: 5 }, up: 18, w: 3, in: { golderz: 1, kohle: 1 }, out: 'schmuck', time: 24, un: [3, 1], desc: 'Fertigt aus Golderz und Kohle funkelnden Schmuck.' },
  seidenfarm: { name: 'Seidenfarm', cat: 'handwerk', s: 3, cost: { g: 350, holz: 14, werkzeug: 3 }, up: 14, w: 3, out: 'seide', time: 20, fert: 'seide', farm: 1, un: [3, 1], desc: 'Maulbeerbäume für Seidenraupen.' },
  schneider:  { name: 'Hofschneiderei', cat: 'handwerk', s: 2, cost: { g: 450, ziegel: 15, stein: 6, werkzeug: 4 }, up: 16, w: 3, in: { seide: 1, wolle: 1 }, out: 'gewaender', time: 18, un: [3, 1], desc: 'Näht aus Seide und Wolle Festgewänder.' },
  theater:    { name: 'Theater', cat: 'dienst', s: 4, cost: { g: 1200, holz: 20, ziegel: 30, stein: 20, werkzeug: 10 }, up: 30, w: 5, rad: 20, serv: 'theater', un: [3, 1], desc: 'Komödien, Dramen und Musik für die feine Gesellschaft.' },
  schloss:    { name: 'Schloss', cat: 'dienst', s: 5, cost: { g: 6000, holz: 60, ziegel: 90, stein: 90, werkzeug: 40 }, up: 60, w: 10, rad: 30, un: [3, 60], desc: 'Das Wahrzeichen deines Inselreichs. Wer es vollendet, hat sein Ziel erreicht.' },
  blumen:     { name: 'Blumenbeet', cat: 'deko', s: 1, cost: { g: 20 }, up: 0, w: 0, deco: .03, rad: 5, un: [0, 30], desc: 'Bunte Blumen heben die Stimmung der Nachbarschaft ein wenig.' },
  park:       { name: 'Schattenbaum', cat: 'deko', s: 1, cost: { g: 25, holz: 1 }, up: 0, w: 0, deco: .03, rad: 5, un: [0, 30], desc: 'Eine alte Linde mit Bank. Hebt die Stimmung in der Nähe.' },
  laterne:    { name: 'Laterne', cat: 'deko', s: 1, cost: { g: 25, holz: 1 }, up: 0, w: 0, deco: .02, rad: 5, un: [0, 30], desc: 'Warmes Licht für dunkle Gassen.' },
  statue:     { name: 'Seefahrerdenkmal', cat: 'deko', s: 2, cost: { g: 300, stein: 12 }, up: 1, w: 0, deco: .06, rad: 9, un: [1, 24], desc: 'Zu Ehren aller, die hinausgefahren sind.' },
  kontor:     { name: 'Kontor', cat: 'hafen', s: 3, cost: { g: 300, holz: 15 }, up: 0, w: 0, coast: 1, store: 60, hidden: 1, un: [0, 0], desc: 'Hafen, Lager und Herz der Siedlung. Zehn Siedler wohnen hier.' },
};
for (const k in B) B[k].id = k;

const SHIPS = {
  kogge:  { name: 'Kogge', cap: 40, speed: 3.1, cost: { g: 500, holz: 30, kleidung: 6 }, un: [1, 12], time: 45 },
  handel: { name: 'Handelsschiff', cap: 90, speed: 3.5, cost: { g: 1400, holz: 60, kleidung: 14, werkzeug: 10 }, un: [2, 24], time: 80 },
};
// Vorrat, den der Aufstieg der Häuser nicht antastet, damit immer Baustoff für Betriebe bleibt
// (wächst mit der höchsten erreichten Stufe, weil auch die Gebäude teurer werden)
const RESERVE = [{ holz: 10, ziegel: 12, stein: 10, werkzeug: 5 }, { holz: 10, ziegel: 14, stein: 12, werkzeug: 5 }, { holz: 14, ziegel: 18, stein: 12, werkzeug: 6 }, { holz: 22, ziegel: 32, stein: 22, werkzeug: 12 }];
const ARM_COST = { g: 400, holz: 10, werkzeug: 5 };
const SETTLE_COST = { g: 300, holz: 40, ziegel: 15, fisch: 5 };

const DIFF = {
  leicht: { name: 'Gemütlich', gold: 3500, holz: 80, tax: 1.25, use: .85, event: .5, ai: 1500, aiMax: 1, info: 'Mehr Startgeld, wenige Unglücke, zurückhaltende Nachbarn.' },
  normal: { name: 'Ausgewogen', gold: 2200, holz: 60, tax: 1, use: 1, event: 1, ai: 960, aiMax: 2, info: 'Das Spiel, wie es gedacht ist.' },
  schwer: { name: 'Stürmisch', gold: 1500, holz: 45, tax: .88, use: 1.1, event: 1.7, ai: 540, aiMax: 2, info: 'Wenig Geld, raue See, ehrgeizige Nachbarn.' },
};

const NEIGHBORS = [
  { name: 'Frida Möwenfels', land: 'Möwenfels', col: '#3f9a63', dark: '#2c7048', mood: 'Freundlich und geschäftstüchtig', greed: 1,
    sells: ['holz', 'weizen', 'hopfen', 'bier', 'werkzeug', 'gewuerze', 'kaese'], buys: ['fisch', 'kleidung', 'ziegel', 'brot', 'wein', 'schmuck', 'stein'] },
  { name: 'Ole Brandhorst', land: 'Brandhorst', col: '#7d52b5', dark: '#5a3987', mood: 'Ehrgeizig und stolz', greed: 1.12,
    sells: ['stein', 'ziegel', 'erz', 'kohle', 'wein', 'golderz', 'seide'], buys: ['holz', 'wolle', 'kleidung', 'bier', 'kaese', 'werkzeug', 'gewaender'] },
];

const SPECIAL = ['hopfen', 'trauben', 'gewuerze', 'seide', 'erz', 'golderz'];
const DEPOSITS = ['stein', 'ton', 'erz', 'golderz'];
const RES_NAME = { weizen: 'Weizen', hopfen: 'Hopfen', trauben: 'Trauben', gewuerze: 'Gewürze', seide: 'Seide', stein: 'Stein', ton: 'Ton', erz: 'Erz', golderz: 'Gold' };
const SERV_NAME = { markt: 'Marktplatz', kapelle: 'Kapelle', wirtshaus: 'Wirtshaus', schule: 'Schule', theater: 'Theater' };
const PRODUCER = {}; // Ware -> Gebäude
for (const k in B) if (B[k].out) PRODUCER[B[k].out] = k;

IR.D = { GOODS, TIERS, CATS, B, SHIPS, RESERVE, ARM_COST, SETTLE_COST, DIFF, NEIGHBORS, SPECIAL, DEPOSITS, RES_NAME, SERV_NAME, PRODUCER,
  ISLAND_NAMES: ['Möwenholm', 'Sturmhaken', 'Krabbeneck', 'Lindenwerder', 'Nebelkoog', 'Silberstrand', 'Falkenriff', 'Honigbucht', 'Rabenfels', 'Wacholm', 'Seidenau', 'Bernhall', 'Distelsand', 'Muschelgrund'],
  SHIP_NAMES: ['Seestern', 'Alte Liebe', 'Windsbraut', 'Morgenröte', 'Kleine Möwe', 'Nordlicht', 'Glückauf', 'Salzprinzessin', 'Wellentanz', 'Kapitänin Jule', 'Sturmvogel', 'Heimkehr'],
  DAY: 420 };
})();
