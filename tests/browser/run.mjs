// Tests navigateur : chaque page de tests/browser/pages joue une vraie partie avec plusieurs
// « téléphones » (iframes) et parfois la TV, sur la FAUSSE base Firebase (jamais la vraie).
// Usage : node tests/browser/run.mjs            → toutes les pages listées ci-dessous
//         node tests/browser/run.mjs pyramide   → seulement celles dont le nom contient « pyramide »
//         node tests/browser/run.mjs --deezer   → inclut aussi les pages qui appellent le vrai Deezer
// Chrome est cherché aux emplacements habituels (ou variable d'environnement CHROME_PATH).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { startServer } from "./serve.mjs";

// page → description. `deezer: true` = appelle le vrai Deezer (réseau), lancé seulement avec --deezer.
const PAGES = [
  { page: "t-ml", name: "most-likely", label: "Most Likely : votes, prédictions, fin" },
  { page: "t-nv", name: "je-n-ai-jamais", label: "Je n'ai jamais : réponses cachées, pronostics" },
  { page: "t-tr", name: "action-ou-verite", label: "Action ou Vérité : tours, jugement, refus" },
  { page: "t-bb", name: "bombe", label: "La Bombe : passes, explosions, survivant" },
  { page: "t-mt", name: "mission-traitre", label: "Mission Traître : rôles, conseil, nuit" },
  { page: "t-rl", name: "roulette", label: "Roulette : tours, duels, distribution", wait: 120 },
  { page: "t-ck", name: "chaos-kings", label: "Chaos Kings : pioche, mécaniques, coupe" },
  { page: "t-mp", name: "monopoly", label: "Monopoly : dés, achats, loyers, fin" },
  { page: "t-pyr", name: "pyramide", label: "La Pyramide : don, menteur, récitation", query: "?tv=1" },
  { page: "t-recap", name: "bilan", label: "Bilan de soirée : journal, XP, lobby, TV" },
  { page: "t-playlist", name: "playlist", label: "Playlist : enchaînement de deux jeux" },
  { page: "t-lobbybt", name: "lobby", label: "Lobby : sélection d'un jeu (hôte / invité)" },
  { page: "t-clean", name: "nettoyage", label: "Retour lobby : nettoyage de la room" },
  { page: "t-bt", name: "blind-test", label: "Blind test : partie complète (vrai Deezer)", deezer: true, wait: 120 },
  { page: "t-bt2", name: "blind-test-tv", label: "Blind test : la TV joue la musique (vrai Deezer)", query: "?s=A", deezer: true, wait: 120 },
  { page: "t-bt2", name: "blind-test-sans-tv", label: "Blind test : sans TV, l'hôte joue (vrai Deezer)", query: "?s=B", deezer: true, wait: 120 },
  { page: "t-bt2", name: "blind-test-tv-bloquee", label: "Blind test : son TV bloqué → l'hôte prend le relais", query: "?s=C", deezer: true, wait: 120 },
  { page: "t-bt2", name: "blind-test-extrait-casse", label: "Blind test : extrait illisible → manche remplacée", query: "?s=D", deezer: true, wait: 120 },
  { page: "t-bt3", name: "blind-test-tv-eteinte", label: "Blind test : TV éteinte en pleine partie", query: "?t=tv", deezer: true, wait: 120 },
  { page: "t-bt3", name: "blind-test-grand-mix", label: "Blind test : Grand mix (12 thèmes)", query: "?t=mix", deezer: true, wait: 90 }
];

const args = process.argv.slice(2);
const withDeezer = args.includes("--deezer");
const filter = args.find(a => !a.startsWith("--"));
const selected = PAGES.filter(p => (withDeezer || !p.deezer) && (!filter || p.name.includes(filter)));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"
  ].filter(Boolean);
  return candidates.find(p => existsSync(p));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const chromePath = findChrome();
if (!chromePath) { console.error("Chrome introuvable : indique son chemin dans la variable CHROME_PATH."); process.exit(1); }

// Ports libres choisis automatiquement (serveur : port 0 ; Chrome : écrit son port dans DevToolsActivePort).
const server = await startServer(0);
const PORT = server.address().port;
const profile = mkdtempSync(path.join(tmpdir(), "partyhub-tests-"));
const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });

let target;
for (let i = 0; i < 80 && !target; i++) {
  await sleep(250);
  try {
    const debug = readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split(/\r?\n/)[0];
    target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find(t => t.type === "page");
  } catch { /* Chrome démarre */ }
}
if (!target) { console.error("Impossible de piloter Chrome."); chrome.kill(); server.close(); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => { ws.onopen = r; });
let id = 0;
const pending = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending[m.id]) { pending[m.id](m.result); delete pending[m.id]; } };
const send = (method, params = {}) => new Promise(r => { pending[++id] = r; ws.send(JSON.stringify({ id, method, params })); });

let failed = 0;
for (const p of selected) {
  await send("Page.navigate", { url: "about:blank" });
  await sleep(200);
  await send("Page.navigate", { url: `http://localhost:${PORT}/__${p.page}.html${p.query || ""}` });
  let out = "";
  const deadline = Date.now() + (p.wait || 60) * 1000;
  while (Date.now() < deadline) {
    await sleep(500);
    const r = await send("Runtime.evaluate", { expression: "document.getElementById('log')?.textContent || ''" });
    out = r?.result?.value || "";
    if (/^FIN$/m.test(out) || out.includes("ÉCHEC :")) break;
  }
  const errors = out.split("\n").filter(l => /ÉCHEC :|ERREUR JS/.test(l));
  const ok = /^FIN$/m.test(out) && !errors.length;
  if (!ok) failed++;
  console.log(`${ok ? "✅" : "❌"} ${p.label}`);
  if (!ok) console.log((errors.length ? errors : ["   (pas de ligne FIN : délai dépassé)", ...out.split("\n").slice(-4)]).map(l => `     ${l}`).join("\n"));
}

console.log(failed ? `\n❌ ${failed}/${selected.length} test(s) navigateur en échec` : `\n✅ ${selected.length} tests navigateur, tout passe`);
if (!withDeezer) console.log("   (tests Blind test avec le vrai Deezer : ajouter --deezer)");
ws.close();
chrome.kill();
server.close();
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* fichiers encore verrouillés par Chrome */ }
process.exit(failed ? 1 : 0);
