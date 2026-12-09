// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation d'Action ou Vérité (logique pure).
const L = await import(ROOT + "games/truth-or-drink/js/truth-logic.js");
const D = await import(ROOT + "games/truth-or-drink/js/dare-content.js");
const { newGame, applyAction, pending, maxTurns } = L;
let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};
const throws = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

check("50 actions par mode", Object.values(D.DARES).map(l => l.length), [50, 50, 50, 50]);
let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1, "short", () => 0.99);
const order = s.players.map(p => p.name);
const H = { name: order.includes("Alex") ? "Alex" : order[0], host: true };
const as = n => ({ name: n, host: n === "Alex" });
check("joueurs test exclus, 2 tours de table", [s.players.length, maxTurns(s)], [3, 6]);
applyAction(s, "start", {}, { name: "Alex", host: true });
const t1 = s.current;
check("tour 1 : le 1er de l'ordre choisit", [s.phase, t1], ["choose", order[0]]);
const other = order.find(n => n !== t1 && n !== "Alex") || order.find(n => n !== t1);
check("un autre ne choisit pas à sa place", throws(() => applyAction(s, "choose", { kind: "truth" }, { name: other })), `C'est à ${t1} de choisir.`);
applyAction(s, "choose", { kind: "dare" }, { name: t1 }, { rng: seeded(1) });
check("Action tirée", [s.phase, s.kind, D.DARES.Party.includes(s.prompt), typeof s.punishment], ["answer", "dare", true, "string"]);
applyAction(s, "done", {}, { name: t1 });
check("phase de jugement, juges = les autres", [s.phase, pending(s).sort()], ["judge", order.filter(n => n !== t1).sort()]);
check("la cible ne se juge pas", throws(() => applyAction(s, "judge", { ok: true }, { name: t1 })), "Tu ne te juges pas toi-même !");
const [j1, j2] = order.filter(n => n !== t1);
applyAction(s, "judge", { ok: false }, { name: j1 });
check("pas deux jugements", throws(() => applyAction(s, "judge", { ok: true }, { name: j1 })), "Tu as déjà jugé.");
applyAction(s, "judge", { ok: false }, { name: j2 });
check("2 « bidon » → punition quand même", [s.phase, s.result.outcome, s.stats[t1].bidon], ["result", "bidon", 1]);
applyAction(s, "next", {}, { name: t1 });
const t2 = s.current;
check("tour 2 : le suivant dans l'ordre", t2, order[1]);
applyAction(s, "choose", { kind: "truth" }, { name: t2 });
applyAction(s, "refuse", {}, { name: t2 });
check("refus → punition directe", [s.result.outcome, s.stats[t2].refused], ["refused", 1]);
applyAction(s, "next", {}, { name: t2 });
const t3 = s.current;
applyAction(s, "choose", { kind: "truth" }, { name: t3 });
applyAction(s, "done", {}, { name: t3 });
const judges3 = order.filter(n => n !== t3);
applyAction(s, "judge", { ok: true }, { name: judges3[0] });
applyAction(s, "judge", { ok: false }, { name: judges3[1] });
check("égalité 1-1 → validé (le doute profite à la cible)", s.result.outcome, "validated");
applyAction(s, "next", {}, { name: t3 });
check("tour 4 : retour au premier", s.current, order[0]);

console.log("\n— Fin et robustesse —");
while (s.phase !== "end") {
  if (s.phase === "choose") applyAction(s, "choose", { kind: "truth" }, { name: s.current });
  else if (s.phase === "answer") applyAction(s, "done", {}, { name: s.current });
  else if (s.phase === "judge") applyAction(s, "close", {}, { name: "Alex", host: true });
  else applyAction(s, "next", {}, { name: s.current });
}
check("fin après 6 tours (2 par joueur)", [s.phase, s.turn], ["end", 6]);
check("chacun est passé 2 fois", order.map(n => s.stats[n].truths + s.stats[n].dares), [2, 2, 2]);

let ok = 0;
for (let g = 0; g < 200; g++) {
  const rng = seeded(500 + g);
  const n = 2 + (g % 19);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, "medium", rng);
  const host = { name: "J0", host: true };
  applyAction(s, "start", {}, host, { rng });
  let guard = 0;
  while (s.phase !== "end" && guard++ < 5000) {
    const c = { rng };
    if (s.phase === "choose") applyAction(s, "choose", { kind: rng() < 0.5 ? "truth" : "dare" }, { name: s.current }, c);
    else if (s.phase === "answer") applyAction(s, rng() < 0.2 ? "refuse" : "done", {}, { name: s.current }, c);
    else if (s.phase === "judge") {
      s.players.forEach(p => { if (s.phase === "judge" && p.name !== s.current && rng() < 0.8) applyAction(s, "judge", { ok: rng() < 0.6 }, { name: p.name }, c); });
      if (s.phase === "judge") applyAction(s, "close", {}, host, c);
    } else applyAction(s, "next", {}, { name: s.current }, c);
  }
  const passes = s.players.map(p => s.stats[p.name].truths + s.stats[p.name].dares);
  if (s.phase === "end" && passes.every(x => x === 3)) ok++;
}
check("200 parties : chacun passe exactement 3 fois", ok, 200);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
