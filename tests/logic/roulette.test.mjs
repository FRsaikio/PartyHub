// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de la Roulette (logique pure).
const L = await import(ROOT + "games/roulette/js/roulette-logic.js");
const { newGame, applyAction, CATEGORIES, SEGMENT } = L;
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
// rng qui force la catégorie : 1re valeur = case, 2e = jitter, 3e = rare (0.99 = pas d'événement)
const forced = (cat, rare = 0.99) => { const vals = [(CATEGORIES.indexOf(cat) + 0.5) / 6, 0.5, rare]; return { rng: () => (vals.length ? vals.shift() : 0.3) }; };

let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1);
check("joueurs test exclus", s.players.map(p => p.name), ["Alex", "Sam", "Léa"]);
applyAction(s, "start", {}, H, { rng: () => 0 });
check("Alex commence", s.current, "Alex");
check("Sam ne tourne pas à la place d'Alex", throws(() => applyAction(s, "spin", {}, as("Sam"))), "C'est à Alex de faire tourner la roue.");

console.log("\n— Alignement de la roue —");
for (const cat of CATEGORIES) {
  const t = newGame([{ name: "A" }, { name: "B" }]);
  t.phase = "play"; t.current = "A"; t.rotation = 137;
  applyAction(t, "spin", {}, { name: "A" }, forced(cat));
  const angle = ((t.rotation % 360) + 360) % 360;
  const under = Math.floor((((360 - angle) % 360)) / SEGMENT); // case sous le pointeur (en haut)
  check(`${cat} : la case sous le pointeur est bien ${cat}`, [CATEGORIES[under], t.spin.category], [cat, cat]);
}

console.log("\n— BOIS / TOUS —");
applyAction(s, "spin", {}, as("Alex"), forced("BOIS"));
check("BOIS : Alex boit 3", [s.spin.category, s.sips.Alex, s.spin.resolved], ["BOIS", 3, true]);
applyAction(s, "next", {}, as("Alex"));
check("au tour de Sam", s.current, "Sam");
applyAction(s, "spin", {}, as("Sam"), forced("TOUS"));
check("TOUS : chacun boit 2", s.sips, { Alex: 5, Sam: 2, "Léa": 2 });
applyAction(s, "next", {}, as("Sam"));

console.log("\n— DISTRIBUE —");
applyAction(s, "spin", {}, as("Léa"), forced("DISTRIBUE"));
check("il faut distribuer exactement 3", throws(() => applyAction(s, "distribute", { give: { Alex: 1 } }, as("Léa"))), "Distribue exactement 3 gorgées.");
check("pas à soi-même", throws(() => applyAction(s, "distribute", { give: { "Léa": 3 } }, as("Léa"))), "Distribution impossible.");
applyAction(s, "distribute", { give: { Alex: 2, Sam: 1 } }, as("Léa"));
check("Alex +2, Sam +1", [s.sips.Alex, s.sips.Sam, s.stats["Léa"].distributed], [7, 3, 3]);
applyAction(s, "next", {}, as("Léa"));

console.log("\n— DUEL —");
applyAction(s, "spin", {}, as("Alex"), forced("DUEL"));
applyAction(s, "duelPick", { opponent: "Sam" }, as("Alex"));
check("Léa ne participe pas", throws(() => applyAction(s, "duelScore", { score: 100 }, as("Léa"))), "Tu ne participes pas au duel.");
s.spin.duel.kind = "reflex";
applyAction(s, "duelScore", { score: 250 }, as("Alex"));
applyAction(s, "duelScore", { score: 310 }, as("Sam"));
check("réflexe : Sam (310 ms) perd et boit", [s.spin.duel.loser, s.sips.Sam, s.stats.Alex.duelsWon], ["Sam", 6, 1]);

console.log("\n— Bonus —");
s.bonuses.Sam.push("mirror");
check("miroir sans cible refusé", throws(() => applyAction(s, "bonus", { bonus: "mirror" }, as("Sam"))), "Choisis à qui renvoyer la punition.");
applyAction(s, "bonus", { bonus: "mirror", target: "Léa" }, as("Sam"));
check("miroir : Sam renvoie ses 3 gorgées à Léa", [s.sips.Sam, s.sips["Léa"]], [3, 5]);
check("une seule protection par punition", throws(() => { s.bonuses.Sam.push("shield"); applyAction(s, "bonus", { bonus: "shield" }, as("Sam")); }), "Ce bonus se joue quand une punition te tombe dessus.");
applyAction(s, "next", {}, as("Alex"));
applyAction(s, "spin", {}, as("Sam"), forced("CHANCE"));
check("CHANCE : Sam gagne un bonus", s.bonuses.Sam.length, 2);
check("le bouclier n'est pas utilisable hors punition", throws(() => applyAction(s, "bonus", { bonus: "shield" }, as("Sam"))), "Ce bonus se joue quand une punition te tombe dessus.");

console.log("\n— Événements rares —");
let t = newGame([{ name: "A" }, { name: "B" }]);
t.phase = "play"; t.current = "A";
const rareRng = key => { const keys = ["double", "furie", "sudden", "jackpot", "mega"]; const vals = [0.05, 0.5, 0.01, (keys.indexOf(key) + 0.5) / 5]; return { rng: () => (vals.length ? vals.shift() : 0.3) }; };
applyAction(t, "spin", {}, { name: "A" }, rareRng("double"));
check("DOUBLE SPIN : A rejoue", (() => { applyAction(t, "next", {}, { name: "A" }); return t.current; })(), "A");
applyAction(t, "spin", {}, { name: "A" }, rareRng("furie"));
applyAction(t, "next", {}, { name: "A" });
applyAction(t, "spin", {}, { name: "B" }, forced("BOIS"));
check("MODE FURIE : gorgées ×2 au tour suivant", t.spin.mult, 2);

console.log("\n— Parties aléatoires —");
let ok = 0;
for (let g = 0; g < 200; g++) {
  const rng = seeded(7 + g);
  const n = 2 + (g % 19);
  t = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g);
  const host = { name: "J0", host: true };
  applyAction(t, "start", {}, host, { rng });
  for (let k = 0; k < 120; k++) {
    const ctx = { rng };
    applyAction(t, "spin", {}, { name: t.current }, ctx);
    const sp = t.spin;
    const others = t.players.filter(p => p.name !== sp.by).map(p => p.name);
    if (sp.category === "DISTRIBUE") applyAction(t, "distribute", { give: { [others[0]]: sp.budget } }, { name: sp.by }, ctx);
    if (sp.category === "DUEL") {
      applyAction(t, "duelPick", { opponent: others[Math.floor(rng() * others.length)] }, { name: sp.by }, ctx);
      applyAction(t, "duelScore", { score: rng() * 500 }, { name: sp.by }, ctx);
      if (rng() < 0.8) applyAction(t, "duelScore", { score: rng() * 500 }, { name: sp.duel.opponent }, ctx);
      else applyAction(t, "closeDuel", {}, { name: sp.by }, ctx);
    }
    applyAction(t, "next", {}, { name: sp.by }, ctx);
  }
  applyAction(t, "end", {}, host);
  const total = Object.values(t.sips).reduce((a, b) => a + b, 0);
  if (t.phase === "end" && total > 0 && Object.values(t.sips).every(v => v >= 0)) ok++;
}
check("200 parties de 120 tours sans incohérence", ok, 200);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
