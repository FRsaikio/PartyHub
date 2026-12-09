// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de Most Likely (logique pure).
const L = await import(ROOT + "games/most-likely/js/ml-logic.js");
const { newGame, applyAction, pending, questionPool } = L;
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

check("au moins 100 questions en Party et en Chaos", [questionPool("Party").length >= 100, questionPool("Chaos").length >= 100], [true, true]);
let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1, "short");
check("joueurs test exclus, 5 manches", [s.players.map(p => p.name), s.maxRounds], [["Alex", "Sam", "Léa"], 5]);
check("seul l'hôte lance", throws(() => applyAction(s, "start", {}, as("Sam"))), "Seul l'hôte peut faire ça.");
applyAction(s, "start", {}, H, { rng: seeded(1) });
check("manche 1, une question", [s.phase, s.round, typeof s.question], ["vote", 1, "string"]);
check("vote sans pari refusé", throws(() => applyAction(s, "vote", { target: "Sam" }, as("Alex"))), "Choisis ton vote et ton pari.");
applyAction(s, "vote", { target: "Sam", prediction: "Sam" }, as("Alex"));
check("pas deux votes", throws(() => applyAction(s, "vote", { target: "Léa", prediction: "Léa" }, as("Alex"))), "Tu as déjà voté.");
check("le joueur test ne bloque pas", pending(s), ["Sam", "Léa"]);
applyAction(s, "vote", { target: "Léa", prediction: "Sam" }, as("Sam"));
applyAction(s, "vote", { target: "Sam", prediction: "Léa" }, as("Léa"), { rng: seeded(2) });
check("tout le monde a voté → révélation", [s.phase, s.result.designated, s.result.tally], ["reveal", "Sam", { Sam: 2, "Léa": 1 }]);
check("vote décisif lu en dernier", s.result.items[s.result.items.length - 1].target, "Sam");
check("bons devins : Alex et Sam", [s.result.prophets.sort(), s.prophet], [["Alex", "Sam"], { Alex: 1, Sam: 1, "Léa": 0 }]);
check("Sam marque 1 désignation + punition", [s.scores.Sam, typeof s.result.penalty], [1, "string"]);

applyAction(s, "next", {}, H, { rng: seeded(3) });
const q1 = s.history[0].question;
check("manche 2, autre question", [s.round, s.question !== q1], [2, true]);
applyAction(s, "vote", { target: "Sam", prediction: "Sam" }, as("Alex"));
applyAction(s, "vote", { target: "Alex", prediction: "Sam" }, as("Sam"));
applyAction(s, "close", {}, H, { rng: seeded(4) });
check("égalité : personne ne boit", [s.result.designated, s.result.tie.sort(), s.result.penalty], [null, ["Alex", "Sam"], null]);

for (let r = 3; r <= 5; r++) { applyAction(s, "next", {}, H); applyAction(s, "close", {}, H); }
applyAction(s, "next", {}, H);
check("fin après 5 manches", [s.phase, s.history.length], ["end", 5]);

console.log("\n— Robustesse —");
let ok = 0;
for (let g = 0; g < 200; g++) {
  const rng = seeded(90 + g);
  const n = 2 + (g % 19);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, "medium");
  applyAction(s, "start", {}, { name: "J0", host: true }, { rng });
  let guard = 0;
  while (s.phase !== "end" && guard++ < 500) {
    if (s.phase === "vote") {
      s.players.forEach(p => { if (s.phase === "vote" && rng() < 0.9) applyAction(s, "vote", { target: s.players[Math.floor(rng() * n)].name, prediction: s.players[Math.floor(rng() * n)].name }, { name: p.name }, { rng }); });
      if (s.phase === "vote") applyAction(s, "close", {}, { name: "J0", host: true }, { rng });
    } else applyAction(s, "next", {}, { name: "J0", host: true }, { rng });
  }
  if (s.phase === "end" && s.history.length === 10 && new Set(s.history.map(h => h.question)).size === 10) ok++;
}
check("200 parties de 10 manches sans question répétée", ok, 200);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
