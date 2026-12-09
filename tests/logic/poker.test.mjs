// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de tables de poker (logique pure, sans Firebase).
const base = ROOT + "games/casino-night/poker/js/";
const { emptyTable, applyAction, potTotal, START_DELAY, NEXT_HAND_DELAY } = await import(base + "poker-logic.js");

let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};

function wallets(names) {
  const chips = Object.fromEntries(names.map(n => [n, 1000]));
  return { chips, w: {
    chipsOf: k => chips[k],
    credit: (k, n) => { chips[k] += n; },
    charge: (k, n) => { if (chips[k] < n) throw new Error("Pas assez de jetons"); chips[k] -= n; }
  } };
}
const me = k => ({ key: k, name: k });
let clock = 1_000_000;
const run = (t, w, who, type, payload = {}) => applyAction(t, type, payload, me(who), w, clock);
// Paquet dans l'ordre de sortie (le croupier dépile par la fin).
const deck = cards => cards.split(" ").reverse();
const stacks = (t, names) => names.map(n => t.seats.find(s => s?.key === n)?.stack);
const toActName = t => t.seats[t.toAct]?.name ?? "-";

// ---------------- Main 1 : tête-à-tête ----------------
console.log("\n— Main 1 : Alex contre Sam (tête-à-tête) —");
{
  const { chips, w } = wallets(["Alex", "Sam"]);
  const t = emptyTable("table-1");
  run(t, w, "Alex", "sit", { seat: 0, buyIn: 500 });
  run(t, w, "Sam", "sit", { seat: 1, buyIn: 500 });
  check("cave prise dans le portefeuille du casino", [chips.Alex, chips.Sam], [500, 500]);
  check("départ programmé dans 3 s", t.startAt === clock + START_DELAY, true);

  clock += 1000; run(t, w, "Alex", "tick");
  check("trop tôt : on attend encore", t.phase, "waiting");

  // Distribution : Sam, Alex, Sam, Alex, puis flop / turn / river.
  clock += 2000; run(t, w, "Sam", "tick", { deck: deck("K♠ A♠ K♥ A♥ 2♦ 7♣ 9♠ J♦ 3♣") });
  check("la main démarre toute seule", t.phase, "preflop");
  check("tête-à-tête : le bouton (Alex) est petite blinde et parle en premier", [t.button, t.sb, t.bb, toActName(t)], [0, 0, 1, "Alex"]);
  check("blinds payées", stacks(t, ["Alex", "Sam"]), [490, 480]);

  let msg = "";
  try { run(t, w, "Sam", "act", { move: "check" }); } catch (e) { msg = e.message; }
  check("Sam ne peut pas parler à la place d'Alex", msg, "Ce n'est pas ton tour.");

  run(t, w, "Alex", "act", { move: "raise", amount: 60 });
  check("Alex relance à 60, à Sam", [t.currentBet, toActName(t)], [60, "Sam"]);
  run(t, w, "Sam", "act", { move: "call" });
  check("le croupier retourne le flop tout seul", [t.phase, t.community], ["flop", ["2♦", "7♣", "9♠"]]);
  check("après le flop, Sam (grosse blinde) parle en premier", toActName(t), "Sam");

  run(t, w, "Sam", "act", { move: "check" });
  run(t, w, "Alex", "act", { move: "raise", amount: 100 });
  run(t, w, "Sam", "act", { move: "call" });
  check("turn", [t.phase, t.community.length, potTotal(t)], ["turn", 4, 320]);
  run(t, w, "Sam", "act", { move: "check" }); run(t, w, "Alex", "act", { move: "check" });
  run(t, w, "Sam", "act", { move: "check" }); run(t, w, "Alex", "act", { move: "check" });
  check("abattage après la river", t.phase, "done");
  check("Alex gagne avec une paire (d'As)", t.results.winners.map(x => [x.name, x.amount, x.hand]), [["Alex", 320, "Paire"]]);
  check("tapis finaux", stacks(t, ["Alex", "Sam"]), [660, 340]);
  check("Sam perd à l'abattage → punition", t.results.punished.map(p => [p.name, p.text]), [["Sam", "🍺 5 gorgées."]]);

  clock += NEXT_HAND_DELAY - 1; run(t, w, "Alex", "tick");
  check("les résultats restent affichés 8 s", t.phase, "done");
  clock += 1; run(t, w, "Alex", "tick");
  check("main suivante : le bouton passe à Sam", [t.phase, t.handNo, t.button], ["preflop", 2, 1]);

  msg = "";
  try { run(t, w, "Sam", "leave"); } catch (e) { msg = e.message; }
  check("impossible de se lever en plein coup", msg, "Couche-toi ou attends la fin de la main pour te lever.");
}

// ---------------- Main 2 : pot séparé ----------------
console.log("\n— Main 2 : Léa à tapis, pot séparé —");
{
  const { chips, w } = wallets(["Léa", "Alex", "Sam"]);
  const t = emptyTable("table-2");
  run(t, w, "Léa", "sit", { seat: 0, buyIn: 100 });
  run(t, w, "Alex", "sit", { seat: 1, buyIn: 500 });
  run(t, w, "Sam", "sit", { seat: 2, buyIn: 500 });
  clock += START_DELAY;
  // Distribution depuis la gauche du bouton (Léa) : Alex, Sam, Léa ×2, puis le board.
  run(t, w, "Léa", "tick", { deck: deck("K♠ Q♠ A♠ K♥ J♦ A♥ 2♦ 7♣ 9♠ 4♥ 3♣") });
  check("bouton Léa, SB Alex, BB Sam, Léa parle", [t.button, t.sb, t.bb, toActName(t)], [0, 1, 2, "Léa"]);

  run(t, w, "Léa", "act", { move: "allin" });
  run(t, w, "Alex", "act", { move: "raise", amount: 300 });
  run(t, w, "Sam", "act", { move: "call" });
  check("flop retourné, Léa à tapis, Alex parle", [t.phase, toActName(t)], ["flop", "Alex"]);
  for (let i = 0; i < 3; i++) { run(t, w, "Alex", "act", { move: "check" }); run(t, w, "Sam", "act", { move: "check" }); }
  check("abattage", t.phase, "done");
  check("Léa gagne le pot principal, Alex le pot séparé", t.results.winners.map(x => [x.name, x.amount]).sort(), [["Alex", 400], ["Léa", 300]]);
  check("tapis finaux (Léa, Alex, Sam)", stacks(t, ["Léa", "Alex", "Sam"]), [300, 600, 200]);
  check("seul Sam boit (Alex a gagné le pot séparé)", t.results.punished.map(p => p.name), ["Sam"]);
  check("détail des pots", t.results.lines.slice(0, 2), [
    "Pot principal (300) → Léa avec Paire.",
    "Pot séparé 1 (400) → Alex avec Paire."
  ]);

  run(t, w, "Léa", "leave");
  check("Léa se lève : ses 300 jetons retournent au casino", [chips["Léa"], t.seats[0]], [1200, null]);
}

// ---------------- Main 3 : tout le monde se couche ----------------
console.log("\n— Main 3 : relance et tout le monde se couche —");
{
  const { chips, w } = wallets(["A", "B", "C"]);
  const t = emptyTable("table-3");
  ["A", "B", "C"].forEach((p, i) => run(t, w, p, "sit", { seat: i, buyIn: 500 }));
  clock += START_DELAY; run(t, w, "A", "tick");
  run(t, w, "A", "act", { move: "raise", amount: 100 });
  run(t, w, "B", "act", { move: "fold" });
  check("B couché peut se lever pendant la main (sa mise reste au pot)", (() => { run(t, w, "B", "leave"); return [chips.B, t.dead]; })(), [990, 10]);
  // C absent : l'hôte le fait jouer → il doit suivre 80, donc il se couche.
  run(t, w, "A", "act", { force: true });
  check("l'hôte fait jouer C absent → couché, A gagne sans abattage", [t.phase, t.results.showdown, t.results.winners[0].name, t.results.winners[0].amount], ["done", false, "A", 130]);
  check("pas de punition sans abattage", t.results.punished, []);
  check("tapis de A", stacks(t, ["A"]), [530]);
}

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
