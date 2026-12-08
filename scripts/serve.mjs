/* Лёгкий локальный HTTP-сервер без сторонних зависимостей. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT || 5500);
const appVersion = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8")
).version;

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2"
};

function resolveRequestPath(requestUrl, host) {
  let pathname;

  try {
    pathname = decodeURIComponent(
      new URL(requestUrl, `http://${host}`).pathname
    );
  } catch {
    return { errorStatus: 400 };
  }

  if (pathname.endsWith("/")) pathname += "index.html";

  const target = path.resolve(root, `.${pathname}`);
  const isInsideProject = target.startsWith(`${root}${path.sep}`) || target === root;

  if (!isInsideProject) return { errorStatus: 403 };
  return { target };
}

const server = http.createServer((request, response) => {
  const resolved = resolveRequestPath(request.url || "/", request.headers.host || "localhost");

  if (resolved.errorStatus) {
    response.writeHead(resolved.errorStatus);
    response.end(resolved.errorStatus === 400 ? "Bad Request" : "Forbidden");
    return;
  }

  fs.readFile(resolved.target, (error, content) => {
    if (error) {
      const status = error.code === "ENOENT" ? 404 : 500;
      response.writeHead(status);
      response.end(status === 404 ? "Not Found" : "Server Error");
      return;
    }

    const extension = path.extname(resolved.target).toLowerCase();
    response.writeHead(200, {
      "Content-Type": contentTypes[extension] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    response.end(content);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`\nРасписание v${appVersion} доступно: http://127.0.0.1:${port}`);
  console.log("Остановить сервер: Ctrl+C\n");
});
