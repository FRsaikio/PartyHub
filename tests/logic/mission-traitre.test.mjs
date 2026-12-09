// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de Mission Traître (logique pure).
const base = ROOT + "games/mission-traitre/js/";
const L = await import(base + "traitor-logic.js");
const { newGame, applyAction, alive, aliveTraitors, aliveInnocents, pending, targetsFor, traitorsFor } = L;

let fails = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${label} : ${JSON.stringify(got)}${ok ? "" : `  (attendu ${JSON.stringify(want)})`}`);
};
const throws = fn => { try { fn(); return ""; } catch (e) { return e.message; } };
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

console.log("\n— Rôles —");
check("traîtres selon la taille : 4→1, 6→1, 7→2, 11→2, 12→3, 20→3", [4, 6, 7, 11, 12, 20].map(traitorsFor), [1, 1, 2, 2, 3, 3]);
const names = ["Alex", "Sam", "Léa", "Max", "Zoé"];
let s = newGame([...names.map(n => ({ name: n })), { name: "Bot", fake: true }], 7, seeded(3));
check("les joueurs test ne jouent pas", s.players.map(p => p.name), names);
check("1 traître pour 5 joueurs", s.players.filter(p => p.role === "traitor").length, 1);
const traitor = s.players.find(p => p.role === "traitor").name;
const innocents = names.filter(n => n !== traitor);
const H = { name: "Alex", host: true };
const as = n => ({ name: n, host: n === "Alex" });
check("seul l'hôte lance", throws(() => applyAction(s, "start", {}, as("Sam"))), "Seul l'hôte peut faire ça.");
check("il faut 4 joueurs", throws(() => applyAction(newGame(names.slice(0, 3).map(n => ({ name: n }))), "start", {}, H)), "Il faut au moins 4 joueurs.");

console.log("\n— Journée et missions —");
applyAction(s, "start", {}, H, { rng: seeded(5) });
check("manche 1, le traître a une mission", [s.phase, s.round, Boolean(s.players.find(p => p.name === traitor).mission)], ["day", 1, true]);
check("un innocent n'a pas de mission", throws(() => applyAction(s, "mission", {}, as(innocents[0]))), "Tu n'as pas de mission.");
applyAction(s, "mission", {}, as(traitor));
applyAction(s, "mission", {}, as(traitor)); // une seule fois par manche
check("mission comptée une fois", [s.missionsDone, s.goal], [1, 3]);
check("le journal ne dit pas qui", s.log[0].includes(traitor), false);

console.log("\n— Table ronde : un innocent banni —");
applyAction(s, "council", {}, H);
check("on ne vote pas pour soi", throws(() => applyAction(s, "vote", { target: "Sam" }, as("Sam"))), "Vote impossible contre ce joueur.");
const victimDay = innocents[0];
names.forEach(n => applyAction(s, "vote", { target: n === victimDay ? innocents[1] : victimDay }, as(n), { rng: seeded(9) }));
check("tous ont voté → dépouillement", [s.phase, s.banish.name, s.banish.role], ["banish", victimDay, "innocent"]);
check("le vote décisif est lu en dernier", s.banish.items[s.banish.items.length - 1].target, victimDay);
check("un banni ne vote plus / ne joue plus", targetsFor(s, victimDay), []);

console.log("\n— Nuit —");
applyAction(s, "night", {}, H);
check("phase nuit", s.phase, "night");
check("le traître ne peut viser qu'un innocent en jeu", targetsFor(s, traitor).includes(traitor), false);
const target = aliveInnocents(s)[0].name;
alive(s).forEach(p => applyAction(s, "nightPick", { target: p.role === "traitor" ? target : traitor }, as(p.name), { rng: seeded(2) }));
check("au matin : la victime des traîtres", [s.phase, s.morning.victim], ["morning", target]);
check("les soupçons des innocents visent le traître", s.morning.suspicions[0]?.name, traitor);

console.log("\n— Fin : les innocents démasquent le traître —");
applyAction(s, "nextRound", {}, H, { rng: seeded(4) });
check("manche 2, nouvelle mission", [s.phase, s.round, s.players.find(p => p.name === traitor).mission.done], ["day", 2, false]);
applyAction(s, "council", {}, H);
alive(s).forEach(p => applyAction(s, "vote", { target: p.name === traitor ? aliveInnocents(s)[0].name : traitor }, as(p.name)));
check("traître banni", [s.banish.name, s.banish.role], [traitor, "traitor"]);
applyAction(s, "night", {}, H);
check("victoire des innocents", [s.phase, s.result.winner], ["end", "innocents"]);
check("punition et récompense tirées", [typeof s.result.punishment, typeof s.result.reward], ["string", "string"]);

console.log("\n— Victoire des traîtres par les missions —");
s = newGame(names.map(n => ({ name: n })), 1, seeded(11));
applyAction(s, "start", {}, H);
const t2 = aliveTraitors(s)[0].name;
for (let r = 0; r < 3 && s.phase !== "end"; r++) {
  applyAction(s, "mission", {}, as(t2));
  if (s.phase === "end") break;
  applyAction(s, "council", {}, H);
  applyAction(s, "closeCouncil", {}, H); // personne ne vote
  applyAction(s, "night", {}, H);
  applyAction(s, "closeNight", {}, H); // traître absent : victime au hasard
  if (s.phase === "morning") applyAction(s, "nextRound", {}, H);
}
check("3 missions ou parité → victoire des traîtres", [s.phase, s.result?.winner], ["end", "traitors"]);

console.log("\n— Parties aléatoires de 4 à 20 joueurs —");
let ended = 0; const wins = { innocents: 0, traitors: 0 }; const rounds = [];
for (let g = 0; g < 340; g++) {
  const rng = seeded(500 + g);
  const n = 4 + (g % 17);
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, rng);
  const host = { name: "J0", host: true };
  applyAction(s, "start", {}, host, { rng });
  for (let step = 0; step < 300 && s.phase !== "end"; step++) {
    const c = { rng };
    if (s.phase === "day") {
      aliveTraitors(s).forEach(p => { if (s.phase === "day" && rng() < 0.4) applyAction(s, "mission", {}, { name: p.name }, c); });
      if (s.phase === "day") applyAction(s, "council", {}, host, c);
    } else if (s.phase === "council") {
      alive(s).forEach(p => { if (s.phase === "council" && rng() < 0.95) { const t = targetsFor(s, p.name); applyAction(s, "vote", { target: t[Math.floor(rng() * t.length)] }, { name: p.name }, c); } });
      if (s.phase === "council") applyAction(s, "closeCouncil", {}, host, c);
    } else if (s.phase === "banish") applyAction(s, "night", {}, host, c);
    else if (s.phase === "night") {
      alive(s).forEach(p => { if (s.phase === "night") { const t = targetsFor(s, p.name); applyAction(s, "nightPick", { target: t[Math.floor(rng() * t.length)] }, { name: p.name }, c); } });
      if (s.phase === "night") applyAction(s, "closeNight", {}, host, c);
    } else if (s.phase === "morning") applyAction(s, "nextRound", {}, host, c);
  }
  if (s.phase === "end") { ended++; wins[s.result.winner]++; rounds.push(s.round); }
}
check("340 parties vont toutes au bout", ended, 340);
console.log(`   victoires (votes au hasard) : innocents ${wins.innocents} · traîtres ${wins.traitors} · ${Math.round(rounds.reduce((a, b) => a + b, 0) / rounds.length)} manches en moyenne`);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
