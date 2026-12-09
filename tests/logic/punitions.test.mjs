// Lancé par tests/run.mjs (ou seul : node tests/logic/<fichier>). Aucun accès réseau ni Firebase.
const ROOT = new URL("../../", import.meta.url).href;
const P = await import(ROOT + "punishments.js");
let fails = 0;
const check = (l, ok, info = "") => { if (!ok) fails++; console.log(`${ok ? "✅" : "❌"} ${l} ${info}`); };
const all = [];
for (const level of [...P.LEVELS, "danger", undefined]) for (const alcohol of [true, false]) for (let i = 0; i < 400; i++) all.push({ level, alcohol, t: P.punishment({ level, alcohol }) });
const risky = /toutes les|d.affilée|45 secondes|spiritueux|3 shots|2 verres/i;
check("aucune punition dangereuse", !all.some(x => risky.test(x.t)));
check("pas d'alcool quand désactivé", !all.filter(x => !x.alcohol).some(x => /gorgée|shot|cul sec|bois|verre/i.test(x.t)), all.filter(x => !x.alcohol).find(x => /gorgée|shot|cul sec|bois|verre/i.test(x.t))?.t || "");
check("soft : jamais de shot ni de cul sec", !all.filter(x => x.level === "soft" && x.alcohol).some(x => /shot|cul sec/i.test(x.t)), all.find(x => x.level === "soft" && x.alcohol && /shot|cul sec/i.test(x.t))?.t || "");
check("aucun {pen} oublié", !all.some(x => x.t.includes("{")));
const share = all.filter(x => x.alcohol && x.level === "normal");
const gages = share.filter(x => /— ou bois|^Jusqu/.test(x.t)).length / share.length;
check("environ 1 sur 4 sans boire directement (alcool ON)", gages > 0.15 && gages < 0.4, `(${Math.round(gages * 100)} %)`);
check("danger = extreme", P.normalizeLevel("danger") === "extreme");
console.log("groupe : " + P.forGroup("Ceux qui l'ont fait", "Bois 3 gorgées 🍻"));
for (const level of P.LEVELS) console.log(`\n[${level}] ` + Array.from({ length: 6 }, () => P.punishment({ level })).join(" ‖ "));
console.log("\n[sans alcool] " + Array.from({ length: 6 }, () => P.punishment({ alcohol: false })).join(" ‖ "));
console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ Toutes les vérifications passent");

// Doublons et volumes
const C = P.CATALOG;
const lists = { ...Object.fromEntries(P.LEVELS.flatMap(l => [[`DRINK.${l}`, C.DRINK[l]], [`DUO.${l}`, C.DUO[l]]])), DUELS: C.DUELS, GAGES: C.GAGES, RULES: C.RULES };
const dups = Object.entries(lists).flatMap(([k, v]) => v.filter((x, i) => v.indexOf(x) !== i).map(x => `${k}: ${x}`));
console.log(dups.length ? "❌ doublons : " + dups.join(" | ") : "✅ aucun doublon");
const banned = /chaise|toutes les|d.affilée|spiritueux/i;
const bad = Object.values(lists).flat().filter(x => banned.test(x));
console.log(bad.length ? "❌ interdits : " + bad.join(" | ") : "✅ aucun texte interdit");
const noAlc = [...C.GAGES, ...C.DUELS, ...C.RULES].filter(x => /gorgée|shot|cul sec|\bbois|verre/i.test(x));
console.log(noAlc.length ? "❌ alcool dans les gages : " + noAlc.join(" | ") : "✅ gages, duels et règles sans alcool");
const softBad = [...C.DRINK.soft, ...C.DUO.soft].filter(x => /shot|cul sec/i.test(x));
console.log(softBad.length ? "❌ soft trop fort : " + softBad.join(" | ") : "✅ soft sans shot ni cul sec");
for (const l of P.LEVELS) console.log(`${l} : ${C.DRINK[l].length} boire seul + ${C.DUO[l].length} complice = ${C.DRINK[l].length + C.DUO[l].length} propres · total ${C.DRINK[l].length + C.DUO[l].length + C.DUELS.length + C.GAGES.length + C.RULES.length}`);
console.log(`communs : ${C.GAGES.length} gages, ${C.DUELS.length} duels, ${C.RULES.length} règles → sans alcool ${C.GAGES.length + C.DUELS.length + C.RULES.length}`);
