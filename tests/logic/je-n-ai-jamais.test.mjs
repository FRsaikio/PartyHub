// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de « Je n'ai jamais » (logique pure).
const L = await import(ROOT + "games/never-have-i-ever/js/never-logic.js");
const { newGame, applyAction, pending } = L;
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
const noRare = { rng: (() => { const r = seeded(5); let first = true; return () => { if (first) { first = false; return 0.9; } return r(); }; })() };

let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1, "short");
check("joueurs test exclus, 8 manches", [s.players.length, s.maxRounds], [3, 8]);
applyAction(s, "start", {}, H, noRare);
check("manche 1", [s.phase, s.round, typeof s.question], ["answer", 1, "string"]);
check("réponse invalide", throws(() => applyAction(s, "answer", { did: "oui", guess: 1 }, as("Alex"))), "Réponds « Déjà fait » ou « Jamais ».");
check("pronostic hors limites", throws(() => applyAction(s, "answer", { did: true, guess: 9 }, as("Alex"))), "Devine un nombre entre 0 et 3.");
applyAction(s, "answer", { did: true, guess: 2 }, as("Alex"));
check("pas deux réponses", throws(() => applyAction(s, "answer", { did: false, guess: 0 }, as("Alex"))), "Tu as déjà répondu.");
check("rien n'est révélé avant la fin", [s.phase, s.result], ["answer", null]);
check("le joueur test ne bloque pas", pending(s), ["Sam", "Léa"]);
applyAction(s, "answer", { did: false, guess: 1 }, as("Sam"));
applyAction(s, "answer", { did: true, guess: 3 }, as("Léa"), { rng: seeded(2) });
check("révélation : 2/3 l'ont fait", [s.phase, s.result.count, s.result.did], ["reveal", 2, ["Alex", "Léa"]]);
check("pronostic exact : Alex marque", [s.result.winners, s.result.exact, s.points.Alex], [["Alex"], true, 1]);
check("compteurs « déjà fait » par joueur", s.did, { Alex: 1, Sam: 0, "Léa": 1 });
check("punition pour ceux qui l'ont fait", typeof s.result.punishment, "string");

console.log("\n— Série de 3 —");
for (let r = 0; r < 2; r++) {
  applyAction(s, "next", {}, H, { rng: () => 0.9 });
  applyAction(s, "answer", { did: true, guess: 1 }, as("Alex"));
  applyAction(s, "answer", { did: false, guess: 1 }, as("Sam"));
  applyAction(s, "answer", { did: false, guess: 0 }, as("Léa"));
}
check("Alex : 3 « déjà fait » d'affilée → série", s.result.streaks, [{ name: "Alex", n: 3 }]);
check("Léa a cassé sa série", s.streak["Léa"], 0);
check("égalité de pronostics : tous les plus proches marquent", s.result.winners, ["Alex", "Sam"]);

console.log("\n— Personne ne l'a fait —");
applyAction(s, "next", {}, H, { rng: () => 0.9 });
["Alex", "Sam", "Léa"].forEach(n => applyAction(s, "answer", { did: false, guess: 0 }, as(n)));
check("0 → pas de punition, tout le monde a deviné", [s.result.count, s.result.punishment, s.result.winners.length], [0, null, 3]);

console.log("\n— Fin —");
while (s.phase !== "end") {
  if (s.phase === "reveal") applyAction(s, "next", {}, H);
  else applyAction(s, "close", {}, H);
}
check("fin après 8 manches", [s.phase, s.history.length], ["end", 8]);

let ok = 0;
for (let g = 0; g < 200; g++) {
  const rng = seeded(300 + g);
  const n = 2 + (g % 19);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, "medium");
  applyAction(s, "start", {}, { name: "J0", host: true }, { rng });
  let guard = 0;
  while (s.phase !== "end" && guard++ < 500) {
    if (s.phase === "answer") {
      s.players.forEach(p => { if (s.phase === "answer" && rng() < 0.9) applyAction(s, "answer", { did: rng() < 0.4, guess: Math.floor(rng() * (n + 1)) }, { name: p.name }, { rng }); });
      if (s.phase === "answer") applyAction(s, "close", {}, { name: "J0", host: true }, { rng });
    } else applyAction(s, "next", {}, { name: "J0", host: true }, { rng });
  }
  if (s.phase === "end" && s.history.length === 15) ok++;
}
check("200 parties de 15 manches (2 à 20 joueurs)", ok, 200);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
