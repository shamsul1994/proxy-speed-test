import http from "node:http";
import { URL, fileURLToPath } from 'node:url';
import fs from "node:fs/promises";
import path from "node:path";
import { createSSEHub } from "./sse.js";

export function startDashboardServer({
  host = "127.0.0.1",
  port = 8787,
  token = null,
  proxiesPath = null,
}) {
  const hub = createSSEHub();
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const publicDir = path.resolve(__dirname, "../public");

  const tokenCheck = token
    ? (req) => {
        const u = new URL(req.url, `http://${req.headers.host}`);
        const qToken = u.searchParams.get("token");
        const auth = req.headers["authorization"];
        return qToken === token || (auth && auth === `Bearer ${token}`);
      }
    : null;

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, `http://${req.headers.host}`);

    if (u.pathname === "/events") {
      hub.handler(req, res, tokenCheck);
      return;
    }

    if (u.pathname === "/api/results") {
      if (tokenCheck && !tokenCheck(req)) {
        res.writeHead(401);
        res.end("Unauthorized");
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(hub.getLast() ?? { cycle: 0, rows: [] }));
      return;
    }

    // Accept uploaded proxies file (plain text). Writes to the configured proxiesPath.
    if (u.pathname === "/api/upload-proxies" && req.method === "POST") {
      if (!proxiesPath) {
        res.writeHead(400);
        res.end('No proxiesPath configured on server');
        return;
      }
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => body += chunk);
      req.on('end', async () => {
        try {
          await fs.writeFile(proxiesPath, body, 'utf8');
          res.writeHead(200);
          res.end('OK');
        } catch (e) {
          res.writeHead(500);
          res.end('Failed to write proxies file');
        }
      });
      return;
    }

    // Static index.html fallback
    let filePath = path.join(
      publicDir,
      u.pathname === "/" ? "/index.html" : u.pathname
    );
    try {
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath);
      const ctype =
        ext === ".html"
          ? "text/html"
          : ext === ".js"
            ? "application/javascript"
            : ext === ".css"
              ? "text/css"
              : "text/plain";
      res.writeHead(200, { "Content-Type": ctype });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  server.listen(port, host, () => {
    console.error(
      `Dashboard: http://${host}:${port}${token ? `?token=${token}` : ""}`
    );
  });

  return {
    broadcast: (payload) => hub.broadcast(payload),
    close: () => server.close(),
  };
}
