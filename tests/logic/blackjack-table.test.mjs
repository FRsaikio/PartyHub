// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de la table de blackjack à plusieurs joueurs (logique pure, sans Firebase).
const base = ROOT + "games/casino-night/js/";
const { emptyTable, applyAction, handTotal } = await import(base + "bj-table-logic.js");

let failures = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};

// Portefeuilles simulés : même contrat que la transaction (chipsOf / credit / charge).
function makeWallets(names) {
  const chips = Object.fromEntries(names.map(n => [n, 1000]));
  return {
    chips,
    w: {
      chipsOf: k => chips[k],
      credit: (k, n) => { chips[k] += n; },
      charge: (k, n) => { if (chips[k] < n) throw new Error(`Pas assez de jetons (${k})`); chips[k] -= n; }
    }
  };
}

const player = key => ({ key, name: key });
const run = (table, w, who, type, payload = {}) => applyAction(table, type, payload, player(who), w);
// Le sabot est dépilé par la fin : on donne les cartes dans l'ordre de sortie.
const rig = (table, codes) => { table.shoe = [...Array(30).fill("2♣"), ...codes.slice().reverse()]; };
const turn = t => (t.turn ? `${t.turn.key}#${t.turn.hand}` : "banque");

// ---------------- Manche 1 : 3 joueurs, séparation, double ----------------
console.log("\n— Manche 1 : Alex, Sam, Léa —");
{
  const { chips, w } = makeWallets(["Alex", "Sam", "Léa"]);
  const t = emptyTable();
  ["Alex", "Sam", "Léa"].forEach(p => run(t, w, p, "sit"));
  // Distribution : Alex, Sam, Léa, banque, Alex, Sam, Léa, banque — puis la suite du sabot.
  rig(t, ["10♠", "9♣", "5♠", "7♦", "6♥", "9♦", "6♣", "10♥", "5♦", "2♠", "K♠", "10♣", "9♥"]);
  run(t, w, "Alex", "bet", { amount: 100 });
  run(t, w, "Sam", "bet", { amount: 200 });
  check("2 mises sur 3 : on attend encore", t.phase, "betting");
  run(t, w, "Léa", "bet", { amount: 100 });

  check("la 3e mise lance la manche toute seule", t.phase, "playing");
  check("premier tour", turn(t), "Alex#0");

  let refused = "";
  try { run(t, w, "Léa", "play", { move: "hit" }); } catch (e) { refused = e.message; }
  check("Léa ne peut pas jouer pendant le tour d'Alex", refused, "Ce n'est pas ton tour.");

  run(t, w, "Alex", "play", { move: "hit" });           // 10+6+5 = 21 → main finie
  check("Alex tire le 5♦ → 21, au tour de Sam", [handTotal(t.seats.Alex.hands[0]), turn(t)], [21, "Sam#0"]);

  run(t, w, "Sam", "play", { move: "split" });          // 9+2 et 9+K
  check("Sam sépare ses 9 : 2 mains", t.seats.Sam.hands.map(handTotal), [11, 19]);
  check("mise de Sam débitée deux fois", chips.Sam, 600);

  run(t, w, "Sam", "play", { move: "hit" });            // 9+2+10 = 21 → main 2
  check("Sam main 1 → 21, puis sa main 2", turn(t), "Sam#1");
  run(t, w, "Sam", "play", { move: "stand" });
  check("au tour de Léa", turn(t), "Léa#0");

  run(t, w, "Léa", "play", { move: "double" });         // 5+6+9 = 20
  check("Léa double → 20, manche réglée", [handTotal(t.seats["Léa"].hands[0]), t.phase], [20, "done"]);
  check("la banque reste à 17", handTotal({ cards: t.dealer }), 17);
  check("gains nets (Alex, Sam, Léa)", ["Alex", "Sam", "Léa"].map(k => t.seats[k].result.net), [100, 400, 200]);
  check("soldes finaux", [chips.Alex, chips.Sam, chips["Léa"]], [1100, 1400, 1200]);

  // Nouvelle manche : miser pendant « done » remet la table à zéro.
  run(t, w, "Léa", "bet", { amount: 50 });
  check("nouvelle manche ouverte par une mise", [t.phase, t.seats.Alex.bet, t.seats["Léa"].bet], ["betting", 0, 50]);
  run(t, w, "Léa", "leave", { key: "Léa" });
  check("Léa quitte la table : mise rendue", [chips["Léa"], Boolean(t.seats["Léa"])], [1200, false]);
}

// ---------------- Manche 2 : assurance + blackjacks ----------------
console.log("\n— Manche 2 : la banque montre un As —");
{
  const { chips, w } = makeWallets(["Alex", "Sam"]);
  const t = emptyTable();
  ["Alex", "Sam"].forEach(p => run(t, w, p, "sit"));
  rig(t, ["10♠", "A♠", "A♥", "9♣", "K♠", "Q♦"]);       // Alex 19, Sam blackjack, banque A + Q
  run(t, w, "Alex", "bet", { amount: 100 });
  run(t, w, "Sam", "bet", { amount: 100 });

  check("phase assurance", t.phase, "insurance");
  check("Sam (blackjack) n'a pas à décider", t.seats.Sam.insuranceDecided, true);
  run(t, w, "Alex", "insurance", { take: true });
  check("banque blackjack → manche réglée directement", t.phase, "done");
  check("Alex : main perdue mais assurance gagnante", [t.seats.Alex.result.net, chips.Alex], [0, 1000]);
  check("Sam : blackjack contre blackjack = égalité", [t.seats.Sam.result.net, chips.Sam], [0, 1000]);
}

// ---------------- Cas limites ----------------
console.log("\n— Cas limites —");
{
  const names = ["J1", "J2", "J3", "J4", "J5", "J6"];
  const { w } = makeWallets(names);
  const t = emptyTable();
  names.slice(0, 5).forEach(p => run(t, w, p, "sit"));
  let msg = "";
  try { run(t, w, "J6", "sit"); } catch (e) { msg = e.message; }
  check("6e joueur refusé", msg, "La table est complète.");
  check("places 1 à 5 attribuées dans l'ordre", names.slice(0, 5).map(n => t.seats[n].index), [0, 1, 2, 3, 4]);

  msg = "";
  try { run(t, w, "J1", "deal"); } catch (e) { msg = e.message; }
  check("distribuer sans aucune mise refusé", msg, "Personne n'a misé.");

  rig(t, ["10♠", "7♦", "6♥", "10♥"]);
  run(t, w, "J1", "bet", { amount: 100 });
  check("1 mise sur 5 : pas de départ automatique", t.phase, "betting");
  run(t, w, "J1", "deal");                               // « Lancer sans attendre »
  check("seul J1 joue (les autres n'ont pas misé)", t.order, ["J1"]);
  msg = "";
  try { run(t, w, "J1", "leave", { key: "J1" }); } catch (e) { msg = e.message; }
  check("impossible de quitter en pleine manche", msg, "Termine la manche avant de quitter la table.");
  run(t, w, "J2", "play", { move: "stand", force: true });
  check("l'hôte fait rester un joueur absent → manche réglée", t.phase, "done");
}

console.log("\n— Départ d'un joueur sans mise —");
{
  const { w } = makeWallets(["A", "B", "C"]);
  const t = emptyTable();
  ["A", "B", "C"].forEach(p => run(t, w, p, "sit"));
  rig(t, ["10♠", "9♣", "7♦", "6♥", "8♦", "10♥"]);
  run(t, w, "A", "bet", { amount: 100 });
  run(t, w, "B", "bet", { amount: 100 });
  check("C n'a pas misé : on attend", t.phase, "betting");
  run(t, w, "C", "leave", { key: "C" });
  check("C part → A et B ont misé → la manche démarre", [t.phase, t.order], ["playing", ["A", "B"]]);
}

console.log(failures ? `\n❌ ${failures} vérification(s) en échec` : "\n✅ Toutes les vérifications passent");
process.exit(failures ? 1 : 0);
