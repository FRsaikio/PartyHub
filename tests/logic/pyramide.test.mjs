// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
const L = await import(ROOT + "games/pyramide/js/pyr-logic.js");
const { newGame, applyAction, pyramidSlots, sipsFor, rankOf, currentCard, openAttacks } = L;
let fails = 0;
const check = (l, g, w) => { const ok = JSON.stringify(g) === JSON.stringify(w); if (!ok) fails++; console.log(`${ok ? "✅" : "❌"} ${l} : ${JSON.stringify(g)}${ok ? "" : ` (attendu ${JSON.stringify(w)})`}`); };
const throws = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const H = { name: "Alex", host: true }, S = { name: "Sam" }, L2 = { name: "Léa" };
const ctx = { rng };

check("pyramide 4 étages = 10 cartes, base d'abord", [pyramidSlots(4).length, pyramidSlots(4)[0], pyramidSlots(4)[9]], [10, { row: 0, col: 0 }, { row: 3, col: 0 }]);
check("gorgées par niveau (étage 3)", ["soft", "normal", "hard", "extreme"].map(l => sipsFor(2, l)), [2, 3, 4, 6]);

let s = newGame([{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }], 1, "short");
check("joueurs test exclus, 4 étages", [s.players.length, s.rows], [3, 4]);
check("seul l'hôte lance", throws(() => applyAction(s, "start", {}, S, ctx)), "Seul l'hôte peut faire ça.");
applyAction(s, "start", {}, H, ctx);
check("4 cartes chacun, 10 dans la pyramide, phase memo", [s.hands.Alex.length, s.hands.Sam.length, s.pyramid.length, s.phase], [4, 4, 10, "memo"]);
const all = [...Object.values(s.hands).flat(), ...s.pyramid.map(p => p.card), ...s.deck];
check("un seul paquet de 52 cartes pour 3 joueurs", all.length, 52);
check("pas de don avant la première carte", throws(() => applyAction(s, "give", { to: "Sam" }, H, ctx)), "Attends qu'une carte soit retournée.");
applyAction(s, "ready", {}, S, ctx);
applyAction(s, "go", {}, H, ctx);
applyAction(s, "flip", {}, H, ctx);
check("première carte : étage 1, 1 gorgée", [s.flipped, L.currentSips(s)], [0, 1]);

// Forcer les cartes pour tester vérité / mensonge.
const rank = rankOf(currentCard(s).card);
const other = rank === "K" ? "Q" : "K";
s.hands.Alex = [other + "S", rank + "H", other + "D", other + "C"];
s.hands.Sam = [other + "S", other + "H", other + "D", other + "C"];
applyAction(s, "give", { to: "Sam" }, H, ctx);
check("pas deux dons sur la même carte", throws(() => applyAction(s, "give", { to: "Léa" }, H, ctx)), "Tu as déjà donné sur cette carte.");
check("pas à soi-même", throws(() => applyAction(s, "give", { to: "Léa" }, L2, ctx) || applyAction(s, "give", { to: "Léa" }, L2, ctx)), "Choisis quelqu'un d'autre.");
check("seule la cible répond", throws(() => applyAction(s, "accept", { id: 1 }, L2, ctx)), "Ce n'est pas à toi de répondre.");
applyAction(s, "challenge", { id: 1 }, S, ctx);
check("Alex montre la mauvaise carte d'abord ? non : seul Alex montre", throws(() => applyAction(s, "reveal", { id: 1, pos: 1 }, S, ctx)), "Ce n'est pas à toi de montrer ta carte.");
applyAction(s, "reveal", { id: 1, pos: 1 }, H, ctx);
check("Alex disait vrai : Sam boit double, carte remplacée", [s.attacks[0].status, s.drinks.Sam, s.hands.Alex[1] !== rank + "H", s.fresh.Alex.pos], ["truth", 2, true, 1]);

applyAction(s, "flip", {}, H, ctx);
const rank2 = rankOf(currentCard(s).card);
const other2 = rank2 === "K" ? "Q" : "K";
s.hands.Sam = [other2 + "S", other2 + "H", other2 + "D", other2 + "C"];
applyAction(s, "give", { to: "Alex" }, S, ctx);
applyAction(s, "challenge", { id: 2 }, H, ctx);
applyAction(s, "reveal", { id: 2, pos: 0 }, S, ctx);
check("Sam bluffait : il boit double, Alex flaire", [s.attacks[1].status, s.drinks.Sam, s.caught.Sam, s.sniffs.Alex], ["lie", 4, 1, 1]);

applyAction(s, "flip", {}, H, ctx);
s.hands["Léa"] = ["KS", "KH", "KD", "KC"].map(c => (rankOf(currentCard(s).card) === "K" ? "QS" : c));
applyAction(s, "give", { to: "Sam" }, L2, ctx);
applyAction(s, "accept", { id: 3 }, S, ctx);
check("Sam accepte un bluff de Léa : bluff compté", [s.drinks.Sam, s.bluffs["Léa"]], [5, 1]);

applyAction(s, "flip", {}, H, ctx);
applyAction(s, "give", { to: "Léa" }, H, ctx);
applyAction(s, "flip", {}, H, ctx);
check("carte suivante : la cible qui n'a pas répondu boit", [s.attacks[3].status, s.drinks["Léa"]], ["drunk", 1]);
check("plus d'attaque ouverte", openAttacks(s).length, 0);

while (s.phase === "play") applyAction(s, "flip", {}, H, ctx);
check("après le sommet : récitation", s.phase, "recall");
check("récitation incomplète refusée", throws(() => applyAction(s, "recall", { guesses: ["A"] }, H, ctx)), "Donne une valeur pour chaque carte.");
applyAction(s, "recall", { guesses: s.hands.Alex.map(rankOf) }, H, ctx);
const wrong = s.hands.Sam.map(c => (rankOf(c) === "A" ? "2" : "A"));
const drinksSam = s.drinks.Sam;
applyAction(s, "recall", { guesses: wrong }, S, ctx);
applyAction(s, "closeRecall", {}, H, ctx);
check("fin : Alex 4/4, Sam 0/4 boit 8, Léa absente", [s.phase, s.recallResult.map(r => `${r.name}:${r.good}`), s.drinks.Sam - drinksSam], ["end", ["Alex:4", "Sam:0"], 8]);

applyAction(s, "restart", {}, H, ctx);
check("rejouer garde les étages", [s.phase, s.rows, Object.keys(s.drinks).length], ["intro", 4, 0]);

let big = newGame(Array.from({ length: 20 }, (_, i) => ({ name: "J" + i })), 1, "infinite");
applyAction(big, "start", {}, { name: "J0", host: true }, ctx);
check("20 joueurs, 7 étages : assez de cartes (2 paquets)", [big.pyramid.length, Object.values(big.hands).flat().every(Boolean), big.pyramid.every(p => p.card)], [28, true, true]);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
