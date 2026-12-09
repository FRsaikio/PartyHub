// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
const { evaluate, buildPots } = await import(ROOT + "games/casino-night/poker/js/poker-rules.js");
let fails = 0;
const ok = (label, cond, info = "") => { if (!cond) fails++; console.log(`${cond ? "✅" : "❌"} ${label}${info ? " : " + info : ""}`); };
const ev = s => evaluate(s.split(" "));
const name = s => ev(s).name;
const beats = (a, b) => ev(a).score > ev(b).score;
const ties = (a, b) => ev(a).score === ev(b).score;

console.log("— Catégories —");
ok("Quinte flush royale", name("A♠ K♠ Q♠ J♠ 10♠ 2♦ 3♣") === "Quinte flush royale");
ok("Quinte flush", name("9♥ 8♥ 7♥ 6♥ 5♥ A♣ K♦") === "Quinte flush");
ok("Carré", name("7♠ 7♥ 7♦ 7♣ K♠ 2♦ 3♣") === "Carré");
ok("Full", name("K♠ K♥ K♦ 2♣ 2♠ 9♦ 3♣") === "Full");
ok("Full avec deux brelans", name("K♠ K♥ K♦ 2♣ 2♠ 2♦ 3♣") === "Full");
ok("Couleur", name("A♦ 9♦ 7♦ 4♦ 2♦ K♠ K♣") === "Couleur");
ok("Suite", name("9♠ 8♥ 7♦ 6♣ 5♠ A♦ A♣") === "Suite");
ok("Petite suite As-2-3-4-5", name("A♠ 2♥ 3♦ 4♣ 5♠ K♦ Q♣") === "Suite");
ok("Brelan", name("Q♠ Q♥ Q♦ 9♣ 4♠ 2♦ 3♣") === "Brelan");
ok("Double paire", name("J♠ J♥ 4♦ 4♣ A♠ 2♦ 9♣") === "Double paire");
ok("Paire", name("10♠ 10♥ 4♦ 8♣ A♠ 2♦ 3♣") === "Paire");
ok("Carte haute", name("A♠ J♥ 9♦ 7♣ 4♠ 3♦ 2♣") === "Carte haute");

console.log("— Départages (là où l'ancien code se trompait) —");
ok("Double paire A-A-K-K bat Q-Q-J-J même avec un meilleur kicker", beats("A♠ A♥ K♦ K♣ 2♠ 3♦ 4♣", "Q♠ Q♥ J♦ J♣ A♦ 3♠ 4♥"));
ok("Paire d'As kicker Roi bat paire d'As kicker Dame", beats("A♠ A♥ K♦ 7♣ 5♠ 3♦ 2♣", "A♦ A♣ Q♦ 7♥ 5♥ 3♠ 2♥"));
ok("Full K sur 2 bat full Q sur A", beats("K♠ K♥ K♦ 2♣ 2♠ 9♦ 3♣", "Q♠ Q♥ Q♦ A♣ A♠ 9♣ 3♥"));
ok("Suite au 6 bat la petite suite au 5", beats("2♠ 3♥ 4♦ 5♣ 6♠ K♦ K♣", "A♠ 2♥ 3♦ 4♣ 5♠ K♥ Q♣"));
ok("Couleur départagée carte par carte", beats("A♦ 9♦ 7♦ 4♦ 3♦ K♠ K♣", "A♥ 9♥ 7♥ 4♥ 2♥ K♦ Q♣"));
ok("Même board, mains qui ne jouent pas → égalité", ties("A♠ K♠ Q♠ J♠ 9♦ 2♥ 3♣", "A♠ K♠ Q♠ J♠ 9♦ 2♣ 3♥"));
ok("Carré : kicker compte", beats("7♠ 7♥ 7♦ 7♣ A♠ 2♦ 3♣", "7♠ 7♥ 7♦ 7♣ K♠ 2♦ 3♣"));

console.log("— Pots —");
let pots = buildPots([{ key: "A", contrib: 100 }, { key: "B", contrib: 100 }, { key: "C", contrib: 100 }]);
ok("3 joueurs à égalité de mise : 1 pot de 300", pots.length === 1 && pots[0].amount === 300, JSON.stringify(pots));
pots = buildPots([{ key: "A", contrib: 50 }, { key: "B", contrib: 200 }, { key: "C", contrib: 200 }]);
ok("A à tapis à 50 : pot principal 150 (A,B,C) + pot séparé 300 (B,C)",
  JSON.stringify(pots) === JSON.stringify([{ amount: 150, eligible: ["A", "B", "C"] }, { amount: 300, eligible: ["B", "C"] }]), JSON.stringify(pots));
pots = buildPots([{ key: "A", contrib: 40, folded: true }, { key: "B", contrib: 100 }, { key: "C", contrib: 100 }]);
ok("A couché : son argent reste dans le pot mais il ne peut pas gagner", pots.length === 1 && pots[0].amount === 240 && pots[0].eligible.join() === "B,C", JSON.stringify(pots));
pots = buildPots([{ key: "A", contrib: 300, folded: true }, { key: "B", contrib: 100 }, { key: "C", contrib: 50 }]);
ok("Joueur couché qui a misé plus que tout le monde : rien ne se perd", pots.reduce((s, p) => s + p.amount, 0) === 450, JSON.stringify(pots));

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les règles sont justes");
process.exit(fails ? 1 : 0);
