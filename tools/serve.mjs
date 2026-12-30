// Serves the game locally the way GitHub Pages does: under /REPO/, never at the
// root, so a wrong address fails here too. Usage: node tools/serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = normalize(fileURLToPath(new URL("..", import.meta.url)));
const base = `/${JSON.parse(readFileSync(join(root, "package.json"), "utf8")).name}/`;
const port = Number(process.argv[2] || process.env.PORT || 8420);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".woff2": "font/woff2",
};

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path === "/" || path + "/" === base) {
      response.writeHead(302, { location: base }).end();
      return;
    }
    const inside = path.startsWith(base) ? path.slice(base.length) : null;
    const file = inside === null ? "" : normalize(join(root, inside === "" || inside.endsWith("/") ? inside + "index.html" : inside));
    const hidden = file.slice(root.length).split(sep).some((part) => part.startsWith("."));
    if (!file.startsWith(root) || hidden) throw new Error("not served");
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type": types[extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
  }
});

server.on("error", (error) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error(`Port ${port} is in use. Try: node tools/serve.mjs ${port + 1}`);
  process.exit(1);
});
server.listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}${base}`));
