// Santé des thèmes du Blind test sur le VRAI Deezer (réseau) : réponses par thème et extraits jouables.
// Usage : node tests/deezer/sante-blind-test.mjs [nombre d'extraits testés par thème]
const ROOT = new URL("../../", import.meta.url).href;
const { THEMES, answersFor } = await import(ROOT + "games/blind-test/js/bt-deezer.js");
const SAMPLE = Number(process.argv[2] || 15);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 4; i++) {
    const d = await (await fetch(url)).json();
    if (d?.error?.code === 4) { await sleep(2500); continue; }
    await sleep(130);
    return d;
  }
  return { error: "quota" };
}
let all = 0, bad = 0;
for (const [key, theme] of Object.entries(THEMES)) {
  if (!theme.playlists.length) continue;
  const tracks = [];
  for (const id of theme.playlists) tracks.push(...(((await get(`https://api.deezer.com/playlist/${id}/tracks?limit=200`)).data) || []).filter(t => t && t.readable !== false && t.preview));
  const answers = answersFor(theme, tracks);
  const sample = answers.flatMap(a => a.tracks.map(t => ({ t, label: a.label }))).sort(() => Math.random() - 0.5).slice(0, SAMPLE);
  const ko = [];
  for (const { t, label } of sample) {
    const fresh = await get(`https://api.deezer.com/track/${t.id}`);
    if (!fresh.preview) ko.push(`${label}${fresh.readable === false ? " (illisible)" : ""}`);
  }
  all += sample.length; bad += ko.length;
  console.log(`${theme.icon} ${theme.name.padEnd(24)} réponses ${String(answers.length).padStart(3)} · sans extrait au moment de jouer : ${ko.length}/${sample.length}${ko.length ? " → " + ko.join(" | ") : ""}`);
}
console.log(`\nTotal : ${bad}/${all} extraits manquants (${Math.round(bad / all * 100)} %)`);
