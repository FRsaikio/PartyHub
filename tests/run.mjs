// Lance tous les tests de logique (règles des jeux, punitions, bilan…) : node tests/run.mjs
// Aucun accès réseau ni Firebase. Un test échoue s'il sort en erreur ou affiche « ❌ ».
// Tests navigateur (plusieurs téléphones + TV sur une fausse base) : node tests/browser/run.mjs
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./logic/", import.meta.url));
const only = process.argv[2];
const files = readdirSync(dir).filter(f => f.endsWith(".test.mjs") && (!only || f.includes(only))).sort();
let failed = 0;
for (const file of files) {
  const run = spawnSync(process.execPath, [dir + file], { encoding: "utf8" });
  const out = `${run.stdout || ""}${run.stderr || ""}`;
  const ok = run.status === 0 && !out.includes("❌");
  if (!ok) failed++;
  console.log(`${ok ? "✅" : "❌"} ${file}`);
  if (!ok) console.log(out.split("\n").filter(l => l.includes("❌") || /Error|at /.test(l)).slice(0, 12).map(l => `     ${l}`).join("\n"));
}
console.log(failed ? `\n❌ ${failed}/${files.length} fichier(s) en échec` : `\n✅ ${files.length} fichiers de tests, tout passe`);
process.exit(failed ? 1 : 0);
