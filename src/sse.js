// builds a tiny Server-Sent Events (SSE) hub
// basically a mini “pub/sub” system that lets Node push JSON updates to any number of connected browsers live over plain HTTP.
export function createSSEHub() {
  const clients = new Set();
  let lastPayload = null;

  function handler(req, res, tokenCheck = null) {
    // Optional token gate
    if (tokenCheck && !tokenCheck(req)) {
      res.writeHead(401); res.end('Unauthorized'); return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('\n');
    const client = { res };
    clients.add(client);

    // Send last payload immediately (so UI has data on connect)
    if (lastPayload) {
      res.write(`data: ${JSON.stringify(lastPayload)}\n\n`);
    }

    req.on('close', () => clients.delete(client));
  }

  function broadcast(payload) {
    lastPayload = payload;
    const data = `data: ${JSON.stringify(payload)}\n\n`;
    for (const c of clients) {
      try { c.res.write(data); } catch { /* drop on error */ }
    }
  }

  function getLast() { return lastPayload; }

  return { handler, broadcast, getLast };
}
