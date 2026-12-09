// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de Chaos Kings (logique pure).
const L = await import(ROOT + "games/chaos-kings/js/kings-logic.js");
const { newGame, applyAction, buildDeck, parseCard, REFLEX_FAIL } = L;
let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};
const throws = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const H = { name: "Alex", host: true };
const as = n => ({ name: n, host: n === "Alex" });
const names = ["Alex", "Sam", "Léa"];

console.log("\n— Paquet —");
const deck = buildDeck(seeded(1));
check("52 cartes + 6 spéciales", deck.length, 58);
check("4 rois exactement", deck.filter(c => c.startsWith("K")).length, 4);
check("lecture d'une carte", [parseCard("10♥").value, parseCard("10♥").suit, parseCard("*JOKER").special], ["10", "♥", true]);

console.log("\n— Tour de jeu —");
let s = newGame([...names.map(n => ({ name: n })), { name: "Bot", fake: true }], 1, seeded(2));
check("joueurs test exclus", s.players.map(p => p.name), names);
applyAction(s, "start", {}, H, { rng: () => 0 });
check("Alex commence", [s.phase, s.current], ["play", "Alex"]);
check("Sam ne pioche pas à la place d'Alex", throws(() => applyAction(s, "draw", {}, as("Sam"))), "C'est à Alex de piocher.");

// On force les cartes en haut du paquet (pop = dernière)
const force = code => { s.deck.push(code); };
force("2♠");
applyAction(s, "draw", {}, as("Alex"));
check("2 : il faut choisir une cible", [s.drawn.mech, s.drawn.done], ["target", false]);
check("pas de tour suivant avant la fin de la carte", throws(() => applyAction(s, "next", {}, as("Alex"))), "La carte n'est pas encore terminée.");
check("seul celui qui a pioché choisit", throws(() => applyAction(s, "target", { target: "Léa" }, as("Sam"))), "C'est au joueur qui a pioché de choisir.");
applyAction(s, "target", { target: "Léa" }, as("Alex"));
applyAction(s, "next", {}, as("Alex"));
check("Léa ciblée, au tour de Sam", [s.drawn.target, s.current, s.stats["Léa"].targeted], ["Léa", "Sam", 1]);

force("8♥");
applyAction(s, "draw", {}, as("Sam"));
applyAction(s, "mate", { target: "Léa" }, as("Sam"));
applyAction(s, "next", {}, as("Sam"));
check("8 : Sam et Léa sont potes", s.mates, { Sam: "Léa" });

force("J♦");
applyAction(s, "draw", {}, as("Léa"));
check("règle trop courte refusée", throws(() => applyAction(s, "rule", { text: "a" }, as("Léa"))), "Écris une vraie règle.");
applyAction(s, "rule", { text: "Interdit de dire « boire »" }, as("Léa"));
applyAction(s, "next", {}, as("Léa"));
check("Valet : règle affichée", s.rules.map(r => r.text), ["Interdit de dire « boire »"]);

force("7♣");
applyAction(s, "draw", {}, as("Alex"));
applyAction(s, "reflex", { ms: 320 }, as("Alex"));
applyAction(s, "reflex", { ms: 510 }, as("Sam"));
applyAction(s, "reflex", { ms: 999 }, as("Sam")); // 2e envoi ignoré
check("course en attente de Léa", s.drawn.done, false);
applyAction(s, "reflex", { ms: 450 }, as("Léa"), { rng: () => 0 });
check("7 : Sam (510 ms) est le plus lent", [s.drawn.loser, s.drawn.done], ["Sam", true]);
applyAction(s, "next", {}, as("Alex"));

force("4♠");
applyAction(s, "draw", {}, as("Sam"));
applyAction(s, "reflex", { ms: 300 }, as("Sam"));
applyAction(s, "closeReflex", {}, as("Sam"), { rng: () => 0 });
check("4 : ceux qui n'ont pas tapé perdent", [s.drawn.reflex.Alex, s.drawn.loser], [REFLEX_FAIL, "Alex"]);
applyAction(s, "next", {}, H);

force("Q♥");
applyAction(s, "draw", {}, as("Léa"));
check("Dame : Léa Maître des questions, carte finie tout de suite", [s.master, s.drawn.done], ["Léa", true]);
applyAction(s, "next", {}, as("Léa"));

console.log("\n— Les rois et la Chaos Cup —");
s.deck = s.deck.filter(c => !c.startsWith("K"));
for (let k = 1; k <= 4; k++) {
  force(`K${["♠", "♥", "♦", "♣"][k - 1]}`);
  const who = s.current;
  applyAction(s, "draw", {}, as(who));
  if (k < 4) applyAction(s, "next", {}, as(who));
}
check("4e roi → finale", [s.phase, s.kings, s.cup.length], ["final", 4, 4]);
applyAction(s, "finish", {}, H);
check("fin de partie", s.phase, "end");
applyAction(s, "restart", {}, H, { rng: seeded(5) });
check("rejouer : nouveau paquet complet", [s.phase, s.deck.length, s.kings], ["intro", 58, 0]);

console.log("\n— Parties complètes aléatoires (2 à 20 joueurs) —");
let ended = 0;
for (let g = 0; g < 300; g++) {
  const rng = seeded(40 + g);
  const n = 2 + (g % 19);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, rng);
  const host = { name: "J0", host: true };
  applyAction(s, "start", {}, host, { rng });
  for (let step = 0; step < 2000 && s.phase !== "end"; step++) {
    const ctx = { rng };
    if (s.phase === "final") { applyAction(s, "finish", {}, host, ctx); continue; }
    const d = s.drawn;
    if (!d || d.closed) { applyAction(s, "draw", {}, { name: s.current }, ctx); continue; }
    if (!d.done) {
      const others = s.players.filter(p => p.name !== d.by);
      if (d.mech === "target") applyAction(s, "target", { target: others[0].name }, { name: d.by }, ctx);
      if (d.mech === "mate") applyAction(s, "mate", { target: others[others.length - 1].name }, { name: d.by }, ctx);
      if (d.mech === "rule") applyAction(s, "rule", { text: "Règle numéro " + step }, { name: d.by }, ctx);
      if (d.mech === "reflex") {
        s.players.forEach(p => { if (s.drawn && !s.drawn.done && rng() < 0.8) applyAction(s, "reflex", { ms: 200 + rng() * 600 }, { name: p.name }, ctx); });
        if (!s.drawn.done) applyAction(s, "closeReflex", {}, { name: d.by }, ctx);
      }
      continue;
    }
    applyAction(s, "next", {}, { name: d.by }, ctx);
  }
  if (s.phase === "end" && s.kings === 4) ended++;
}
check("300 parties vont jusqu'au 4e roi", ended, 300);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
