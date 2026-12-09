// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
// Simulation de la Bombe (logique pure).
const L = await import(ROOT + "games/bomb-timer/js/bomb-logic.js");
const { newGame, applyAction, alive, nextAlive, livesFor } = L;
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
const names = ["Alex", "Sam", "Léa", "Max"];

console.log("\n— Mise en place —");
let s = newGame([...names.map(n => ({ name: n })), { name: "Bot", fake: true }], 9);
check("joueurs test exclus, 3 vies à 4", [s.players.map(p => p.name), s.players.map(p => p.lives)], [names, [3, 3, 3, 3]]);
check("vies selon la taille : 6→3, 7→2, 13→1", [livesFor(6), livesFor(7), livesFor(13)], [3, 2, 1]);
check("seul l'hôte lance", throws(() => applyAction(s, "start", {}, as("Sam"))), "Seul l'hôte peut faire ça.");
applyAction(s, "start", {}, H, { rng: () => 0 }); // part d'Alex
check("bombe 1 en route, partie d'Alex, catégorie", [s.phase, s.round, s.holder, s.prompt.kind, s.fuse > 10000], ["live", 1, "Alex", "category", true]);

console.log("\n— Passes et mèche —");
const h1 = s.handId;
check("pas ton tour", throws(() => applyAction(s, "pass", { handId: h1, remaining: 9000 }, as("Sam"))), "Ce n'est pas toi qui as la bombe.");
s.modifier = null;
applyAction(s, "pass", { handId: h1, remaining: 9000 }, as("Alex"));
check("passée à Sam avec la mèche restante", [s.holder, s.fuse, s.handId], ["Sam", 9000, h1 + 1]);
applyAction(s, "pass", { handId: h1, remaining: 8000 }, as("Sam"));
check("une action sur une ancienne main est ignorée", s.holder, "Sam");

console.log("\n— Contestation —");
check("Sam ne conteste pas la réponse d'Alex… si, il peut (il n'est pas l'auteur)", throws(() => applyAction(s, "contest", { handId: s.handId, remaining: 7000 }, as("Sam"))), "");
check("l'auteur ne conteste pas sa propre réponse", throws(() => applyAction(s, "contest", { handId: s.handId, remaining: 7000 }, as("Alex"))), "Tu ne peux pas contester cette réponse.");
applyAction(s, "contest", { handId: s.handId, remaining: 7000 }, as("Léa"));
check("majorité (2 sur 3) → la bombe revient à Alex", [s.holder, s.fuse, s.stats.Alex.contested], ["Alex", 7000, 1]);

console.log("\n— Pouvoirs —");
applyAction(s, "power", { handId: s.handId, remaining: 6000, power: "reverse" }, as("Alex"));
check("demi-tour : Alex garde la bombe, sens inversé", [s.holder, s.direction, s.fuse], ["Alex", -1, 6000]);
check("un seul pouvoir par bombe", throws(() => applyAction(s, "power", { handId: s.handId, remaining: 5000 }, as("Alex"))), "Tu as déjà utilisé ton pouvoir pour cette bombe.");
applyAction(s, "pass", { handId: s.handId, remaining: 5000 }, as("Alex"));
check("sens inverse : Alex → Max", s.holder, "Max");
applyAction(s, "power", { handId: s.handId, remaining: 4000, power: "trap" }, as("Max"));
applyAction(s, "pass", { handId: s.handId, remaining: 4000 }, as("Max"));
check("piège : Léa reçoit la moitié de la mèche", [s.holder, s.fuse], ["Léa", 2000]);
applyAction(s, "power", { handId: s.handId, remaining: 1900, power: "skip" }, as("Léa"));
check("saut : Léa → (Sam sauté) → Alex", s.holder, "Alex");

console.log("\n— Explosion —");
applyAction(s, "explode", { handId: s.handId - 1 }, as("Sam"));
check("explosion sur une ancienne main ignorée", s.phase, "live");
applyAction(s, "explode", { handId: s.handId }, as("Alex"), { partyMode: "Party" });
check("BOUM sur Alex : 2 vies", [s.phase, s.boom.name, s.players[0].lives, typeof s.boom.punishment], ["boom", "Alex", 2, "string"]);
check("seul l'hôte ou le perdant relance", throws(() => applyAction(s, "next", {}, as("Sam"))), "L'hôte (ou celui qui a explosé) relance la bombe.");

console.log("\n— Fantôme —");
s.players[3].lives = 1; // Max
applyAction(s, "next", {}, as("Alex"), { rng: seeded(3) });
s.holder = "Max";
applyAction(s, "explode", { handId: s.handId }, as("Max"));
check("Max éliminé", [s.players[3].out, s.boom.eliminated], [2, true]);
applyAction(s, "next", {}, H, { rng: seeded(4) });
check("la nouvelle bombe part du suivant de Max (Alex)", s.holder, "Alex");
const before = s.fuse;
applyAction(s, "shake", { handId: s.handId, remaining: before }, as("Max"));
check("fantôme : -3 s", s.fuse, before - 3000);
check("une fois par bombe", throws(() => applyAction(s, "shake", { handId: s.handId, remaining: 5000 }, as("Max"))), "Tu as déjà secoué cette bombe.");
check("un vivant ne secoue pas", throws(() => applyAction(s, "shake", { handId: s.handId, remaining: 5000 }, as("Sam"))), "Seuls les fantômes (éliminés) peuvent secouer la bombe.");
check("le cercle saute les éliminés", nextAlive(s, "Léa", 1), "Alex");

console.log("\n— Syllabes —");
s = newGame(names.map(n => ({ name: n })), 1, "syllables");
check("sans dictionnaire chargé : refus", throws(() => applyAction(s, "start", {}, H)), "Dictionnaire pas encore chargé, réessaie.");
applyAction(s, "start", { pool: ["ON", "AN", "TR"] }, H, { rng: () => 0 });
const syl = s.prompt.syllable;
const word = { ON: "maison", AN: "banane", TR: "train" }[syl];
check("mot sans la syllabe refusé", throws(() => applyAction(s, "pass", { handId: s.handId, remaining: 5000, word: "zzzz" }, as("Alex"))), `Le mot doit contenir « ${syl} ».`);
applyAction(s, "pass", { handId: s.handId, remaining: 5000, word: word.toUpperCase() }, as("Alex"));
check("mot valide accepté (majuscules/accents normalisés)", [s.holder, s.usedWords], ["Sam", [word]]);
s.prompt.syllable = syl;
check("mot déjà utilisé refusé", throws(() => applyAction(s, "pass", { handId: s.handId, remaining: 5000, word }, as("Sam"))), "Mot déjà utilisé pendant cette bombe.");

console.log("\n— Parties aléatoires 2 à 20 joueurs —");
let ended = 0;
for (let g = 0; g < 380; g++) {
  const rng = seeded(100 + g);
  const n = 2 + (g % 19);
  const mode = ["categories", "questions", "syllables"][g % 3];
  s = newGame(Array.from({ length: n }, (_, i) => ({ name: "J" + i })), g, mode);
  const host = { name: "J0", host: true };
  const ctx = { rng };
  applyAction(s, "start", { pool: ["ON", "AN", "ER"] }, host, ctx);
  for (let step = 0; step < 5000 && s.phase !== "end"; step++) {
    if (s.phase === "boom") { applyAction(s, "next", {}, host, ctx); continue; }
    const r = rng();
    const remaining = s.fuse - Math.floor(rng() * 4000);
    if (remaining <= 0 || r < 0.05) { applyAction(s, "explode", { handId: s.handId }, { name: "J1" }, ctx); continue; }
    if (r < 0.12 && !s.powers[s.holder]) { applyAction(s, "power", { handId: s.handId, remaining }, { name: s.holder }, ctx); continue; }
    if (r < 0.16) { const ghost = s.players.find(p => p.out && !s.ghosts[p.name]); if (ghost) { applyAction(s, "shake", { handId: s.handId, remaining }, { name: ghost.name }, ctx); continue; } }
    if (r < 0.2 && s.lastPass && s.lastPass.handId === s.handId && s.mode !== "syllables") {
      const c = alive(s).find(p => p.name !== s.lastPass.from && !s.contest.includes(p.name));
      if (c) { applyAction(s, "contest", { handId: s.handId, remaining }, { name: c.name }, ctx); continue; }
    }
    const word = "x" + (s.prompt.syllable || "").toLowerCase() + String(step).replace(/[0-9]/g, d => "abcdefghij"[d]);
    applyAction(s, "pass", { handId: s.handId, remaining, word }, { name: s.holder }, ctx);
  }
  if (s.phase === "end" && s.result.winner) ended++;
}
check("380 parties (3 modes, 2 à 20 joueurs) finissent avec un gagnant", ended, 380);

console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
process.exit(fails ? 1 : 0);
