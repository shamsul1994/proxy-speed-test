import axios from 'axios';
import { request as undiciRequest } from 'undici';
import { HttpProxyAgent } from 'http-proxy-agent';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { median, p95, controllerWithTimeout } from './utils.js';

/** Choose appropriate Node-style Agents for axios */
function makeNodeAgents(proxyUrl) {
  const p = proxyUrl.trim().toLowerCase();
  if (p.startsWith('http://') || p.startsWith('https://')) {
    return { httpAgent: new HttpProxyAgent(proxyUrl), httpsAgent: new HttpsProxyAgent(proxyUrl) };
  }
  if (p.startsWith('socks://') || p.startsWith('socks5://')) {
    const a = new SocksProxyAgent(proxyUrl);
    return { httpAgent: a, httpsAgent: a };
  }
  throw new Error(`Unsupported proxy protocol: ${proxyUrl}`);
}

/**
 * Perform N GETs through the proxy using chosen client.
 * Times are computed over successful requests only.
 */
export async function probeProxy({ proxyUrl, target, runs = 3, timeoutMs = 3000, fastFail = false, client = 'axios' }) {
  const okTimes = [];
  let success = 0;

  // Precreate axios instance with agents for connection reuse
  let axiosInstance = null;
  if (client === 'axios') {
    const { httpAgent, httpsAgent } = makeNodeAgents(proxyUrl);
    axiosInstance = axios.create({
      httpAgent,
      httpsAgent,
      // We validate status manually to count only 2xx as success
      validateStatus: () => true,
      timeout: timeoutMs,
      headers: {
        'user-agent': 'proxy-tester/1.0 (+https://npmjs.com/package/proxy-tester)',
        'accept': '*/*',
      },
      maxRedirects: 0,
    });
  }

  for (let i = 0; i < runs; i++) {
    const { ac, cleanup } = controllerWithTimeout(timeoutMs);
    const start = Date.now();
    try {
      if (client === 'axios') {
        const res = await axiosInstance.get(target, { signal: ac.signal });
        const ok = res.status >= 200 && res.status < 300;
        if (ok) {
          success += 1;
          okTimes.push(Math.max(0, Date.now() - start));
        } else if (fastFail && i === 0) {
          cleanup();
          break;
        }
      } else if (client === 'undici') {
        // Not supported in this build; throw to surface fast
        throw new Error('undici client not supported with proxy');
      } else {
        throw new Error(`Unknown client: ${client}`);
      }
    } catch (e) {
      if (fastFail && i === 0) {
        cleanup();
        break;
      }
      // swallow; counts as failure
    } finally {
      cleanup();
    }
  }

  const successRate = runs ? success / runs : 0;
  const medianMs = okTimes.length ? median(okTimes) : Number.NaN;
  const p95Ms = okTimes.length ? p95(okTimes) : Number.NaN;
  return { successRate, medianMs, p95Ms };
}
