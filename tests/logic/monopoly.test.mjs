// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation du Monopoly Party (logique pure).
const L = await import(ROOT + "games/monopolit/js/mono-logic.js");
const { newGame, applyAction, TILES, rentOf, wealth, quarterOwned, upgradeCost } = L;
let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};
const throws = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
// rng qui donne des dés précis : dice(a, b) → valeurs pour floor(r*6)+1
const dice = (...vals) => { const q = vals.map(v => (v - 1) / 6 + 0.01); return { rng: () => (q.length ? q.shift() : 0.99) }; };
const H = { name: "Alex", host: true };
const as = n => ({ name: n, host: n === "Alex" });
const idx = name => TILES.findIndex(t => t.name === name);

let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1, "short");
check("joueurs test exclus, 8 tours, 15 jetons", [s.players.length, s.maxRounds, s.players[0].coins], [3, 8, 15]);
check("8 lieux en 4 quartiers de 2", TILES.filter(t => t.type === "property").map(t => t.quarter).join(","), "neon,neon,roof,roof,club,club,vip,vip");
applyAction(s, "start", {}, H, { rng: () => 0 });
check("Alex commence", s.players[s.current].name, "Alex");
check("Sam ne joue pas à la place d'Alex", throws(() => applyAction(s, "roll", {}, as("Sam"))), "C'est le tour de Alex.");

console.log("\n— Achat —");
applyAction(s, "roll", {}, as("Alex"), dice(1, 2)); // 3 → Taxe soirée ; pas une propriété
check("dés 1+2 → case 3 (Taxe)", [s.dice, s.players[0].pos, TILES[3].type], [[1, 2], 3, "tax"]);
check("taxe : -2 jetons + gorgées", [s.players[0].coins, s.players[0].sips], [13, 2]);
check("pas de fin de tour avant d'avoir lancé… (déjà lancé ici) → fin OK", throws(() => applyAction(s, "end", {}, as("Alex"))), "");
// Sam : tombe sur Bar Néon (1)
applyAction(s, "roll", {}, as("Sam"), dice(4, 3)); // 7 → Prison
check("Sam en prison", [s.players[1].pos, s.players[1].skip], [7, true]);
applyAction(s, "end", {}, as("Sam"));
applyAction(s, "roll", {}, as("Léa"), dice(5, 1)); // 6 → Club Luna
check("Léa sur Club Luna, achat proposé", [TILES[s.players[2].pos].name, s.pending?.type], ["Club Luna", "buy"]);
applyAction(s, "buy", { yes: true }, as("Léa"));
check("Léa achète (15-4)", [s.owners[6], s.players[2].coins], ["Léa", 11]);
applyAction(s, "end", {}, as("Léa"));
check("Sam (prison) est sauté : retour à Alex, tour 2", [s.players[s.current].name, s.round], ["Alex", 2]);

console.log("\n— Loyer, quartier, rénovation —");
s.owners[idx("Bar Néon")] = "Léa"; s.levels[idx("Bar Néon")] = 0;
check("Léa a tout le Quartier Néon", quarterOwned(s, "neon", "Léa"), true);
check("loyer Club Luna : 2 × quartier = 4", rentOf(s, 6).coins, 4);
s.current = 2; s.rolled = true; s.pending = null;
applyAction(s, "upgrade", { tile: 6 }, as("Léa"));
check("rénovation Club Luna : coûte 2, loyer 2×2×2 = 8", [s.levels[6], s.players[2].coins, rentOf(s, 6).coins, upgradeCost(TILES[6])], [1, 9, 8, 2]);
check("pas de rénovation d'un lieu d'un autre", throws(() => applyAction(s, "upgrade", { tile: 8 }, as("Léa"))), "Ce lieu n'est pas à toi.");
s.current = 0; s.rolled = false; s.players[0].pos = 0; s.players[0].coins = 20; s.players[0].sips = 0;
applyAction(s, "roll", {}, as("Alex"), dice(2, 4)); // 6 → Club Luna (Léa)
check("Alex paie 8 jetons à Léa + gorgées", [s.players[0].coins, s.players[2].coins, s.players[0].sips > 0], [12, 17, true]);
applyAction(s, "end", {}, as("Alex"));

console.log("\n— Double, duel, casino, chance —");
s.current = 0; s.rolled = false; s.players[0].pos = 3;
applyAction(s, "roll", {}, as("Alex"), dice(3, 3)); // 6 → 9 Duel
check("double 3+3 → Duel, rejoue ensuite", [TILES[s.players[0].pos].type, s.replay], ["duel", true]);
check("pas de fin avant le duel", throws(() => applyAction(s, "end", {}, as("Alex"))), "Termine d'abord l'action de la case.");
applyAction(s, "duelPick", { opponent: "Sam" }, as("Alex"));
check("Léa ne déclare pas le gagnant", throws(() => applyAction(s, "duelWinner", { winner: "Alex" }, { name: "Léa" })), "Seuls les duellistes (ou l'hôte) déclarent le gagnant.");
const samCoins = s.players[1].coins;
applyAction(s, "duelWinner", { winner: "Alex" }, as("Sam"));
check("Sam perd : -2 jetons et boit", [s.players[1].coins, s.players[1].sips > 0], [samCoins - 2, true]);
applyAction(s, "end", {}, as("Alex"));
check("double → Alex rejoue", [s.players[s.current].name, s.rolled], ["Alex", false]);
applyAction(s, "roll", {}, as("Alex"), dice(2, 3)); // 9+5=14 Casino
check("Casino", s.pending?.type, "casino");
const c0 = s.players[0].coins;
applyAction(s, "casino", { play: true }, as("Alex"), { rng: () => 0.1 });
check("casino gagné : +3 net", s.players[0].coins, c0 + 3);
applyAction(s, "end", {}, as("Alex"));

console.log("\n— Fin —");
s = newGame([{ name: "A" }, { name: "B" }], 2, "short");
applyAction(s, "start", {}, { name: "A", host: true }, { rng: () => 0 });
s.owners[idx("VIP Club")] = "B"; s.levels[idx("VIP Club")] = 2;
check("fortune = jetons + prix + rénovations", wealth(s, s.players[1]), 15 + 12 + 2 * 6);
applyAction(s, "finish", {}, { name: "A", host: true });
check("classement final", [s.phase, s.result.ranking[0].name], ["end", "B"]);

console.log("\n— Parties aléatoires —");
let ok = 0;
for (let g = 0; g < 300; g++) {
  const rng = seeded(11 + g);
  const n = 2 + (g % 9);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, "medium");
  applyAction(s, "start", {}, { name: "J0", host: true }, { rng });
  let guard = 0;
  while (s.phase !== "end" && guard++ < 5000) {
    const p = s.players[s.current];
    const me = { name: p.name };
    const c = { rng };
    if (!s.rolled) { applyAction(s, "roll", {}, me, c); continue; }
    const pend = s.pending;
    if (pend?.type === "buy") applyAction(s, "buy", { yes: p.coins >= TILES[pend.tile].price && rng() < 0.8 }, me, c);
    else if (pend?.type === "challenge") applyAction(s, "challenge", { done: rng() < 0.6 }, me, c);
    else if (pend?.type === "casino") applyAction(s, "casino", { play: p.coins >= 2 && rng() < 0.5 }, me, c);
    else if (pend?.type === "duel") {
      const o = s.players.find(x => x !== p);
      if (!pend.opponent) applyAction(s, "duelPick", { opponent: o.name }, me, c);
      else applyAction(s, "duelWinner", { winner: rng() < 0.5 ? p.name : pend.opponent }, me, c);
    } else if (pend?.type === "distribute") applyAction(s, "distribute", { give: { [s.players.find(x => x !== p).name]: pend.sips } }, me, c);
    else if (pend?.type === "swap") applyAction(s, "swap", { target: s.players.find(x => x !== p).name }, me, c);
    else if (pend?.type === "freeUpgrade") {
      const mine = Object.keys(s.owners).find(i => s.owners[i] === p.name && (s.levels[i] || 0) < 3);
      applyAction(s, "upgrade", { tile: mine }, me, c);
    } else {
      const mine = Object.keys(s.owners).find(i => s.owners[i] === p.name && (s.levels[i] || 0) < 3);
      if (mine && rng() < 0.2) { try { applyAction(s, "upgrade", { tile: mine }, me, c); } catch { /* pas assez */ } }
      applyAction(s, "end", {}, me, c);
    }
    if (s.players.some(x => x.coins < 0)) throw new Error("jetons négatifs");
  }
  if (s.phase === "end" && s.round > s.maxRounds) ok++;
}
check("300 parties (2 à 10 joueurs) vont au bout, jamais de jetons négatifs", ok, 300);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
