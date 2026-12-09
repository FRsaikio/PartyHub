// Noms d'œuvres tirés des titres / albums Deezer (sans réseau).
const ROOT = new URL("../../", import.meta.url).href;
const { albumLabel } = await import(ROOT + "games/blind-test/js/bt-deezer.js");
const T = [
  ["The Last of Us", "The Last of Us", "The Last of Us"],
  ['God of War (From "God of War" Soundtrack)', "God of War (PlayStation Soundtrack)", "God of War"],
  ["Pokémon", "Game On!", "Pokémon"],
  ["Gris, Pt. 1", "Gris (Original Game Soundtrack)", "Gris"],
  ["Apex Legends: Main Theme", "Apex Legends (Original Soundtrack)", "Apex Legends"],
  ["Main Theme", "Age of Empires Definitive Edition (Original Soundtrack)", "Age of Empires"],
  ["Left Behind", "The Last of Us - Vol. 2 (Video Game Soundtrack)", "The Last of Us"],
  ["Terran One", "StarCraft Original Soundtrack", "StarCraft"],
  ["Get Jinxed", "The Music of League of Legends, Vol. 1", "League of Legends"],
  ["TEARS", "Max Payne 3 Official Soundtrack", "Max Payne 3"],
  ["Halo 3: One Final Effort : Halo 3: One Final Effort", "The Greatest Video Game Music", "Halo 3"],
  ["Tetris Theme (Korobeiniki) : Tetris Theme (Korobeiniki)", "The Greatest Video Game Music", "Tetris"],
  ["Super Mario Bros. Theme (Overworld Theme)", "40 Classic Video Game Songs", "Super Mario Bros."],
  ['Skyrim - "Dragonborn Theme”', "Level 3", "Skyrim"],
  ["Pokémon®", "Level 3", "Pokémon"],
  ["MEGALOVANIA", "UNDERTALE Soundtrack", "UNDERTALE"],
  ["Uncharted - Drake's Fortune: Nate’s Theme : Uncharted - Drake's Fortune: Nate’s Theme", "The Greatest Video Game Music", "Uncharted"],
  ["Wings of Liberty", "StarCraft II Original Soundtrack", "StarCraft II"],
  ["Hearthstone - Main Theme", "Hearthstone - Main Theme", "Hearthstone"],
  ["Travesti (Remasterisé en 2009)", "Starmania (Remasterisé en 2009)", "Starmania"],
  ["Ca Ira Mon Amour (Extrait De “1789”)", "1789, Les Amants De La Bastille", "1789"],
  ["L'assasymphonie", "Mozart l'Opera Rock (standard)", "Mozart l'Opera Rock"],
  ["Memory", "The Essential Barbra Streisand", "Memory"]
];
let fails = 0;
for (const [title, album, want] of T) {
  const got = albumLabel({ title, album: { title: album } });
  if (got !== want) fails++;
  console.log(`${got === want ? "✅" : "❌"} ${title.slice(0, 40).padEnd(42)} → ${got}${got === want ? "" : ` (attendu ${want})`}`);
}
console.log(fails ? `❌ ${fails} échec(s)` : "✅ OK");
