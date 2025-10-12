import fs from 'node:fs/promises';
import { URL } from 'node:url';

const SUPPORTED = new Set(['http:', 'https:', 'socks:', 'socks5:']);

/** Load proxies file; filter comments/blank; validate URL/scheme */
export async function loadProxies(filePath) {
  let text;
  try {
    text = await fs.readFile(filePath, 'utf8');
  } catch (e) {
    const err = new Error(`Failed to read proxies file: ${filePath}`);
    err.code = 'FILE_READ';
    throw err;
  }

  const lines = text.split(/\r?\n/).map(l => l.trim());
  const proxies = [];
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    let urlStr = line;
    // Normalize socks5:// to socks:// for agent libs that accept both
    if (urlStr.startsWith('socks5://')) urlStr = 'socks://' + urlStr.slice('socks5://'.length);
    try {
      const u = new URL(urlStr);
      if (!SUPPORTED.has(u.protocol)) {
        throw new Error(`Unsupported scheme: ${u.protocol || '(none)'}`);
      }
      if (!u.hostname || !u.port) {
        throw new Error('Missing host or port');
      }
      proxies.push(u.toString());
    } catch (e) {
      throw new Error(`Invalid proxy line: "${line}" -> ${e.message}`);
    }
  }
  if (!proxies.length) {
    throw new Error('No proxies found in file.');
  }
  return proxies;
}
