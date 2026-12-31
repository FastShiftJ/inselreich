/* Inselreich – Kampagne: sechs Aufträge, die das Spiel Schritt für Schritt erklären */
(function () {
'use strict';
const IR = globalThis.IR, D = IR.D, { B, GOODS } = D;
const cnt = (s, t) => { let n = 0; for (const b of s.b) if (b.o === 0 && b.t === t && b.c >= 1 && !b.ruin) n++; return n; };
const conn = (s, t) => { let n = 0; for (const b of s.b) if (b.o === 0 && b.t === t && b.c >= 1 && b.con && !b.ruin) n++; return n; };
const build = (t, n, txt, how) => ({ txt, how, show: t, prog: s => [Math.min(n, conn(s, t)), n] });
const made = (g, n, txt, how, show) => ({ txt, how, show, prog: s => [Math.min(n, s.produced[g] || 0), n] });
const pop = (t, n, txt, how) => ({ txt, how, win: 'uebersicht', prog: s => [Math.min(n, Math.floor(t === 0 ? s.popTotal() : s.popTier(t))), n] });

const M = [
  { title: 'Ein neues Zuhause', reward: 400,
    intro: 'Nach langer Fahrt legt dein Schiff an. Zehn Siedler, etwas Holz und viel Hoffnung: Mehr braucht es nicht für einen Anfang. Sorge zuerst für Holz, Fisch und Dächer über dem Kopf.',
    steps: [
      build('holz', 1, 'Baue einen Holzfäller mit Weg zum Kontor', 'Tippe unten auf „Bauen“, dann auf „Rohstoffe“, und setze einen Holzfäller an den Waldrand. Wähle danach „Weg“ und ziehe vom Holzfäller bis zum Kontor am Hafen. Der Träger bringt das Holz über den Weg ins Lager.'),
      build('fischer', 1, 'Baue eine Fischerhütte an der Küste', 'Fischerhütten stehen direkt am Wasser. Auch sie brauchen einen Weg zum Kontor. Grün heißt: Hier geht es. Rot heißt: Hier geht es nicht, und daneben steht der Grund.'),
      build('haus', 3, 'Baue 3 Wohnhäuser am Weg', 'Häuser füllen sich von allein, wenn es Fisch gibt und ein Weg zum Kontor führt. Bewohner zahlen Steuern und arbeiten in den Betrieben.'),
      build('markt', 1, 'Baue einen Marktplatz zwischen die Häuser', 'Der Kreis zeigt, welche Häuser der Markt versorgt. Baue ihn so, dass viele Häuser hineinpassen.'),
      pop(0, 30, 'Lass dein Dorf auf 30 Bewohner wachsen', 'Baue weitere Häuser im Umkreis des Marktes. Wird der Fisch knapp, hilft eine zweite Fischerhütte.'),
    ] },
  { title: 'Warme Kleidung', reward: 500,
    intro: 'Der Wind vom Meer ist kalt. Deine Fischer wünschen sich warme Kleidung. Dafür brauchst du deine erste Warenkette: Schafe geben Wolle, die Weberei macht daraus Kleidung.',
    steps: [
      build('schaeferei', 2, 'Baue 2 Schäfereien', 'Zwei Schäfereien lasten eine Weberei aus. In der Beschreibung jedes Betriebs siehst du, was hineinkommt und was herauskommt.'),
      build('weberei', 1, 'Baue eine Weberei', 'Der Träger der Weberei holt Wolle aus dem Lager und bringt fertige Kleidung zurück. Steht der Betrieb still, zeigt ein Zeichen über dem Dach den Grund.'),
      made('kleidung', 8, 'Stelle 8 Kleidungsstücke her', 'Tippe die Weberei an: Dort siehst du Auslastung, Vorrat und was gerade fehlt.', 'weberei'),
      build('brunnen', 1, 'Baue einen Brunnen gegen Feuer', 'Irgendwann brennt es einmal. Ein Brunnen in der Nähe löscht von allein.'),
      pop(0, 60, 'Lass dein Dorf auf 60 Bewohner wachsen', 'Tippe ein Haus an, um seine Wünsche zu sehen. Volle Häuser zahlen mehr Steuern. In der „Übersicht“ steht, was gerade klemmt.'),
    ] },
  { title: 'Handwerk hat goldenen Boden', reward: 700,
    intro: 'Aus Fischern können Handwerker werden. Ein Haus steigt von allein auf, wenn alle Wünsche erfüllt sind und Holz und Ziegel im Lager liegen. Ziegel brennst du aus Ton.',
    steps: [
      build('tongrube', 1, 'Baue eine Tongrube auf dem Tonvorkommen', 'Tonvorkommen sind rötliche Flächen im Gras. Ist die Grube gewählt, leuchten passende Felder auf.'),
      build('ziegelei', 1, 'Baue eine Ziegelei', 'Sie macht aus jedem Ton einen Ziegel.'),
      pop(1, 1, 'Lass das erste Haus zu Handwerkern aufsteigen', 'Das Haus braucht: voll besetzt, Fisch, Kleidung, Marktplatz und je 3 Holz und Ziegel im Lager.'),
      made('brot', 6, 'Backe 6 Brote', 'Weizenfarm → Windmühle → Bäckerei. Baue zwei Farmen für eine Mühle. Alle brauchen Wegeanschluss.', 'baeckerei'),
      build('kapelle', 1, 'Baue eine Kapelle', 'Dafür brauchst du auch Stein aus dem Steinbruch.'),
      pop(1, 45, 'Erreiche 45 Handwerker', 'Je mehr Handwerker, desto höher die Steuern. Achte darauf, dass Brot und Kleidung mitwachsen.'),
    ] },
  { title: 'Neue Ufer', reward: 1000,
    intro: 'Auf deiner Insel wächst kein Hopfen, und Erz gibt es auch nicht. Zeit, die Segel zu setzen! Gründe eine Siedlung auf einer anderen Insel und verbinde sie mit einer Handelsroute.',
    steps: [
      { txt: 'Besiedle eine zweite Insel', how: 'Öffne die „Karte“ und tippe eine freie Insel mit Hopfen oder Erz an. Wähle „Siedlung gründen“ und setze das Kontor an die Küste. Dein Schiff nimmt 40 Holz, 15 Ziegel und 5 Fisch mit.', win: 'karte', prog: s => [Math.min(1, s.stats.settled), 1] },
      { txt: 'Baue auf der neuen Insel Hopfen an oder fördere Erz', how: 'Auf der neuen Insel wohnen zehn Siedler. Das reicht für die ersten Betriebe. Auch dort brauchst du Wege zum Kontor.', show: 'hopfen', prog: s => [s.b.some(b => b.o === 0 && (b.t === 'hopfen' || b.t === 'erzmine') && b.c >= 1 && b.con) ? 1 : 0, 1] },
      { txt: 'Richte eine Handelsroute ein und liefere 10 Waren', how: 'Öffne „Schiffe“, wähle dein Schiff und füge eine Lieferung hinzu: Ware, Startinsel, Zielinsel, Menge. Danach fährt es von allein.', win: 'schiffe', prog: s => [Math.min(10, Math.floor(s.stats.traded)), 10] },
      made('bier', 5, 'Braue 5 Fässer Bier', 'Die Brauerei kann auf der Hopfeninsel oder zu Hause stehen. Handwerker freuen sich außerdem über ein Wirtshaus.', 'brauerei'),
      made('werkzeug', 5, 'Schmiede 5 Werkzeuge', 'Erz und Kohle werden zu Eisen, Eisen wird zu Werkzeug. Kohle macht der Köhler aus Holz. Erz findest du auf einer anderen Insel oder kaufst es bei Ole Brandhorst.', 'werkzeug'),
    ] },
  { title: 'Gute Nachbarn', reward: 1400,
    intro: 'Zwei Nachbarn teilen das Meer mit dir. Mit ihnen kannst du handeln und Verträge schließen. Beeile dich aber: Auch sie suchen freie Inseln. Und im Westen wurden Piraten gesichtet …',
    steps: [
      { txt: 'Verkaufe Waren an einen Nachbarn', how: 'Öffne „Nachbarn“, wähle „Verkaufen“ und eine Ware, von der du genug hast. Das Schiff des Nachbarn holt sie ab und bezahlt sofort.', win: 'nachbarn', prog: s => [Math.min(1, s.stats.sold), 1] },
      { txt: 'Schließe einen Liefervertrag ab', how: 'Ein Vertrag wiederholt einen Handel alle zweieinhalb Minuten. Erfüllst du ihn, steigt dein Ansehen. Ab gutem Ansehen gibt es Abkommen.', win: 'nachbarn', prog: s => [Math.min(1, s.stats.contracts), 1] },
      build('wachturm', 1, 'Baue einen Wachturm nahe am Hafen', 'Er vertreibt Piraten, die in seine Reichweite kommen. Alternativ rüstet die Werft Schiffe mit Kanonen aus.'),
      { txt: 'Überstehe einen Piratenangriff', how: 'Sobald der Wachturm steht, lassen die Piraten nicht lange auf sich warten.', prog: s => [Math.min(1, s.camp && s.camp.raid === 2 ? 1 : 0), 1] },
      pop(2, 30, 'Erreiche 30 Kaufleute', 'Handwerkerhäuser steigen auf, wenn Bier, Brot, Kleidung, Fisch, Kapelle und Wirtshaus da sind. Kosten: 5 Ziegel, 3 Stein und 2 Werkzeug je Haus.'),
    ] },
  { title: 'Glanz des Reiches', reward: 3000,
    intro: 'Man spricht an fernen Höfen von deinem Inselreich. Nun fehlen nur noch die feinen Leute. Sie wollen Käse, Gewürze, Wein und Schmuck – und Kultur.',
    steps: [
      made('kaese', 10, 'Lass 10 Käse reifen', 'Milchhof → Käserei. Zwei Höfe für eine Käserei.', 'kaeserei'),
      { txt: 'Beschaffe Gewürze', how: 'Gewürze wachsen nur auf manchen Inseln. Besiedle eine davon oder kaufe bei Frida Möwenfels.', win: 'karte', prog: s => [s.isl.some(i => i.o === 0 && i.stock.gewuerze >= 1) || s.produced.gewuerze ? 1 : 0, 1] },
      build('schule', 1, 'Baue eine Schule', 'Kaufleute wollen, dass ihre Kinder lesen lernen.'),
      pop(3, 1, 'Lass die ersten Adligen einziehen', 'Ein Kaufmannshaus steigt auf, wenn alle Wünsche erfüllt sind. Kosten: 8 Ziegel, 6 Stein und 4 Werkzeug.'),
      { txt: 'Feiere ein großes Fest', how: 'Tippe einen Marktplatz an und wähle „Fest feiern“. Das hebt die Stimmung auf der ganzen Insel.', show: 'markt', prog: s => [Math.min(1, s.stats.feasts), 1] },
      build('theater', 1, 'Baue ein Theater', 'Kultur für die feine Gesellschaft.'),
      pop(3, 40, 'Erreiche 40 Adlige', 'Wein, Schmuck und Festgewänder heben ihre Zufriedenheit. Ab 60 Adligen kannst du das Schloss bauen.'),
    ] },
];

class Campaign {
  constructor(s) { this.s = s; this.m = 0; this.done = []; this.raid = 0; this.over = false; this.pending = true; }
  get mission() { return M[this.m]; }
  tick() {
    if (this.over || this.pending) return; const s = this.s, m = M[this.m]; let all = true;
    m.steps.forEach((st, i) => { if (this.done[i]) return; const [a, b] = st.prog(s); if (a >= b) { this.done[i] = 1; s.emit('step', { i, txt: st.txt }); } else all = false; });
    if (this.m === 4) { // Piraten kommen, wenn der Turm steht
      if (!this.raid && this.done[2] && !s.pirate && s.time > (this.raidT || (this.raidT = s.time + 25))) { this.raid = 1; s.event('piraten', { isl: s.b.find(b => b.t === 'wachturm' && b.o === 0).i }); }
      if (this.raid === 1 && (!s.pirate || s.pirate.st === 'flieht')) this.raid = 2;
    }
    if (all) { s.gold += m.reward; s.emit('mission', { m: this.m, reward: m.reward }); if (this.m >= M.length - 1) { this.over = true; s.emit('campaign', {}); } else { this.m++; this.done = []; this.pending = true; } }
  }
  begin() { this.pending = false; this.s.emit('missionStart', { m: this.m }); }
  save() { return { m: this.m, done: this.done, raid: this.raid, over: this.over, pending: this.pending }; }
  load(o) { Object.assign(this, o); }
}
IR.Campaign = Campaign; IR.MISSIONS = M;
})();
