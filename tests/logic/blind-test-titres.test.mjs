// Nettoyage des titres Deezer pour le Blind test (sans réseau).
const ROOT = new URL("../../", import.meta.url).href;
const { workName, cleanTitle } = await import(ROOT + "games/blind-test/js/bt-deezer.js");
let fails = 0;
const cases = [
  ['Theme From "The Chronicles Of Narnia: The Voyage Of The Dawn Treader"', "The Chronicles Of Narnia"],
  ["Un collège fou fou fou (Générique original de la série télé)", "Un collège fou fou fou"],
  ["La chanson de Candy (Générique de la série TV)", "La chanson de Candy"],
  ['Libérée, Délivrée (De "La Reine des Neiges"/Bande Originale Française)', "La Reine des Neiges"],
  ["James Bond (Thème)", "James Bond"],
  ["Star Wars Main Title", "Star Wars"],
  ['God of War (From "God of War" Soundtrack)', "God of War"],
  ["Questions pour un Champion (Générique fin)", "Questions pour un Champion"]
];
for (const [title, want] of cases) {
  const got = workName(title) || cleanTitle(title);
  const ok = got === want;
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${title} → ${got}${ok ? "" : ` (attendu ${want})`}`);
}
console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");
