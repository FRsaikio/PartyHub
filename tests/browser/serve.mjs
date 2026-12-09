// Serveur de test : sert le projet, mais remplace /firebase.js par la fausse base en mémoire
// (tests/browser/fake-firebase.js) — les tests ne touchent JAMAIS la vraie base.
// Les pages de test sont servies sous /__t-<nom>.html (fichiers tests/browser/pages/t-<nom>.html).
// Usage seul : node tests/browser/serve.mjs [port]  puis ouvrir http://localhost:8766/__t-ml.html
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("./", import.meta.url));
const root = fileURLToPath(new URL("../../", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json" };

export function startServer(port = 8766) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const file = url === "/firebase.js" ? path.join(here, "fake-firebase.js")
      : url.startsWith("/__t-") ? path.join(here, "pages", url.slice(3))
      : url === "/__poker.html" ? path.join(here, "pages", "testroot-poker.html")
      : path.join(root, url === "/" ? "index.html" : url);
    if (!path.resolve(file).startsWith(path.resolve(root))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise(resolve => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.argv[2] || 8766);
  await startServer(port);
  console.log(`Serveur de test sur http://localhost:${port} (fausse base Firebase)`);
}
