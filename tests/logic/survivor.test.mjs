// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de Survivor (logique pure, sans Firebase).
const base = ROOT + "games/survivor/js/";
const L = await import(base + "survivor-logic.js");
const { newGame, applyAction, ranking, candidatesFor, pending, alive, FALSE_START } = L;

let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};
const throws = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } };

// rng déterministe
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const host = { name: "Alex", host: true };
const as = name => ({ name, host: name === "Alex" });

console.log("\n— Mise en place —");
let s = newGame([{ name: "Alex", host: true }, { name: "Sam" }, { name: "Léa" }, { name: "Bot", fake: true }, { name: "Max" }], 42);
check("les joueurs test ne jouent pas", s.tribe.map(p => p.name), ["Alex", "Sam", "Léa", "Max"]);
check("4 joueurs : 3 flambeaux chacun", s.tribe.map(p => p.lives), [3, 3, 3, 3]);
check("seul l'hôte lance", throws(() => applyAction(s, "start", {}, as("Sam"))), "Seul l'hôte peut faire ça.");
check("il faut 3 joueurs", throws(() => applyAction(newGame([{ name: "A" }, { name: "B" }]), "start", {}, { name: "A", host: true })), "Il faut au moins 3 joueurs sur l'île.");

// Force une épreuve réflexe (rng contrôlé : pas d'événement manche 1, 0.1 < 0.6 → téléphone, 0.1 → reflex)
const ctx = rngValues => { const vals = [...rngValues]; return { rng: () => (vals.length ? vals.shift() : 0.5) }; };
applyAction(s, "start", {}, host, ctx([0.1, 0.1]));
check("manche 1 : épreuve réflexe", [s.round, s.phase, s.challenge.kind], [1, "challenge", "reflex"]);

console.log("\n— Épreuve téléphone —");
applyAction(s, "submit", { score: 312 }, as("Alex"));
applyAction(s, "submit", { score: 250 }, as("Sam"));
applyAction(s, "submit", { score: 999 }, as("Sam")); // 2e essai ignoré
applyAction(s, "submit", { score: FALSE_START }, as("Léa"));
check("en attente de Max", pending(s), ["Max"]);
applyAction(s, "submit", { score: 401 }, as("Max"), ctx([0, 0, 0.9]));
check("tout le monde a joué → résultat", s.phase, "challengeResult");
check("classement (plus rapide d'abord)", ranking(s).map(r => r.name), ["Sam", "Alex", "Max", "Léa"]);
check("Sam gagne et est immunisé, Léa (faux départ) boit", [s.challenge.winner, s.challenge.loser, s.tribe.find(p => p.name === "Sam").immune], ["Sam", "Léa", true]);
check("une punition est tirée", typeof s.challenge.punishment, "string");

console.log("\n— Conseil —");
applyAction(s, "openCouncil", {}, host);
check("Alex ne peut pas viser Sam (immunisé) ni lui-même", candidatesFor(s, "Alex"), ["Léa", "Max"]);
check("vote contre l'immunisé refusé", throws(() => applyAction(s, "vote", { target: "Sam" }, as("Alex"))), "Tu ne peux pas voter contre ce joueur.");
check("un joueur test ou inconnu ne vote pas", throws(() => applyAction(s, "vote", { target: "Léa" }, as("Bot"))), "Seuls les survivants votent au conseil.");
// Léa a une idole, Max a un vote double
s.tribe.find(p => p.name === "Léa").advantages.push("idol");
s.tribe.find(p => p.name === "Max").advantages.push("double");
check("idole hors conseil… ici on est au conseil, Léa la joue", throws(() => applyAction(s, "play", { advantage: "idol" }, as("Léa"))), "");
check("Léa ne peut pas la rejouer", throws(() => applyAction(s, "play", { advantage: "idol" }, as("Léa"))), "Tu n'as pas cet avantage.");
applyAction(s, "play", { advantage: "double" }, as("Max"));
applyAction(s, "vote", { target: "Léa" }, as("Alex"));
check("pas deux votes", throws(() => applyAction(s, "vote", { target: "Max" }, as("Alex"))), "Tu as déjà voté.");
applyAction(s, "vote", { target: "Léa" }, as("Sam"));
applyAction(s, "vote", { target: "Alex" }, as("Léa"));
check("3/4 ont voté", pending(s), ["Max"]);
applyAction(s, "vote", { target: "Alex" }, as("Max"));
check("tous ont voté → dépouillement", s.phase, "reveal");
check("votes contre Léa annulés par l'idole, Alex prend 1+2", s.reveal.tally, { Alex: 3 });
check("Alex perd un flambeau", [s.reveal.loser, s.reveal.lifeLoss, s.tribe.find(p => p.name === "Alex").lives, s.reveal.eliminated], ["Alex", 1, 2, false]);
check("le vote décisif est révélé en dernier", s.reveal.items[s.reveal.items.length - 1].target, "Alex");
check("votes annulés révélés d'abord", s.reveal.items.slice(0, 2).map(i => i.void), ["idole", "idole"]);

console.log("\n— Élimination, jury et finale —");
// Joue jusqu'à la finale avec des votes ciblés sur Max puis Léa
function playRound(target, rng = seeded(7)) {
  applyAction(s, "next", {}, host, { rng });
  if (s.phase !== "challenge") return;
  if (s.challenge.kind === "physical") applyAction(s, "judge", { winner: null, loser: null }, host, { rng });
  else applyAction(s, "closeChallenge", {}, host, { rng });
  s.tribe.forEach(p => { p.immune = false; }); // pas d'immunité pour garder le test simple
  applyAction(s, "openCouncil", {}, host);
  alive(s).forEach(p => {
    const t = p.name === target ? candidatesFor(s, p.name)[0] : target;
    applyAction(s, "vote", { target: t }, as(p.name), { rng });
  });
}
for (let i = 0; i < 3; i++) playRound("Max");
check("Max éliminé après 3 conseils", [s.tribe.find(p => p.name === "Max").dead, s.firstOut], [true, "Max"]);
check("un éliminé ne vote plus", throws(() => { s.phase = "council"; s.council = { votes: {}, idols: [], doubled: [], blocked: [] }; applyAction(s, "vote", { target: "Sam" }, as("Max")); }), "Seuls les survivants votent au conseil.");
s.phase = "reveal";
let guard = 0;
while (s.phase !== "final" && s.phase !== "end" && guard++ < 10) playRound("Léa");
check("il reste 2 survivants → finale", [s.phase, s.final?.finalists.length], ["final", 2]);
const [f1, f2] = s.final.finalists;
check("un finaliste ne vote pas au jury", throws(() => applyAction(s, "juryVote", { finalist: f1 }, as(f1))), "Seul le jury (les éliminés) vote en finale.");
const jurors = s.tribe.filter(p => p.dead).map(p => p.name);
jurors.forEach(j => applyAction(s, "juryVote", { finalist: f2 }, as(j)));
check("le jury désigne le Survivant", [s.phase, s.result.winner], ["end", f2]);

console.log("\n— Rejouer —");
applyAction(s, "restart", { players: [{ name: "Alex" }, { name: "Sam" }, { name: "Léa" }, { name: "Max" }, { name: "Zoé" }] }, host);
check("nouvelle partie avec la nouvelle venue", [s.phase, s.tribe.length, s.round], ["intro", 5, 0]);

console.log("\n— Parties aléatoires complètes (robustesse) —");
let ended = 0;
const rounds = {};
for (let g = 0; g < 360; g++) {
  const rng = seeded(1000 + g);
  const count = 3 + (g % 18); // de 3 à 20 joueurs (le maximum de la room)
  const names = Array.from({ length: count }, (_, i) => "J" + (i + 1));
  s = newGame(names.map(n => ({ name: n })));
  const H = { name: "A", host: true };
  applyAction(s, "start", {}, H, { rng });
  for (let step = 0; step < 400 && s.phase !== "end"; step++) {
    if (s.phase === "challenge") {
      if (s.challenge.kind === "physical") {
        const al = alive(s).map(p => p.name);
        applyAction(s, "judge", { winner: al[0], loser: al[al.length - 1] }, H, { rng });
      } else {
        alive(s).forEach(p => applyAction(s, "submit", { score: Math.floor(rng() * 500) }, { name: p.name }, { rng }));
      }
    } else if (s.phase === "challengeResult") applyAction(s, "openCouncil", {}, H, { rng });
    else if (s.phase === "council") {
      alive(s).forEach(p => {
        if (p.advantages.length && rng() < 0.5) {
          const a = p.advantages[0];
          const others = alive(s).filter(o => o.name !== p.name);
          try { applyAction(s, "play", { advantage: a, target: others[0]?.name }, { name: p.name }, { rng }); } catch { /* ok */ }
        }
        if (s.phase !== "council") return;
        const c = candidatesFor(s, p.name);
        if (c.length && !s.council.votes[p.name]) applyAction(s, "vote", { target: c[Math.floor(rng() * c.length)] }, { name: p.name }, { rng });
      });
      if (s.phase === "council") applyAction(s, "closeCouncil", {}, H, { rng });
    } else if (s.phase === "reveal") applyAction(s, "next", {}, H, { rng });
    else if (s.phase === "final") {
      s.tribe.filter(p => p.dead).forEach(p => applyAction(s, "juryVote", { finalist: s.final.finalists[Math.floor(rng() * 2)] }, { name: p.name }, { rng }));
    }
    if (s.tribe.some(p => p.lives < 0 || (p.dead && p.lives > 0 && false))) throw new Error("vies négatives");
  }
  if (s.phase === "end" && s.result.winner) ended++;
  (rounds[count] ||= []).push(s.round);
}
check("360 parties de 3 à 20 joueurs vont toutes au bout avec un gagnant", ended, 360);
const avg = n => Math.round(rounds[n].reduce((x, y) => x + y, 0) / rounds[n].length);
console.log("   manches en moyenne : " + [3, 5, 6, 9, 10, 15, 20].map(n => `${n} joueurs → ${avg(n)}`).join(" · "));
check("flambeaux de départ : 3 / 2 / 1", [L.livesFor(4), L.livesFor(8), L.livesFor(20)], [3, 2, 1]);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
