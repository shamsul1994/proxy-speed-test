#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { loadProxies } from '../src/proxies.js';
import { probeProxy } from '../src/core.js';
import { SlidingWindowStore } from '../src/slidingWindow.js';
import { scoreOf } from '../src/scorer.js';
import { renderTable } from '../src/table.js';
import { sleep } from '../src/utils.js';
import { startDashboardServer } from '../src/server.js';

const program = new Command();

program
  .name('proxy-tester')
  .description('Benchmark proxies for latency & reliability, rank with sliding window')
  .option('--proxies <path>', 'path to proxies.txt', 'examples/proxies.txt')
  .option('--target <url>', 'target URL to GET', 'https://www.google.com/generate_204')
  .option('--runs <n>', 'requests per proxy per cycle', v => parseInt(v, 10), 3)
  .option('--timeout <ms>', 'per-request timeout (ms)', v => parseInt(v, 10), 3000)
  .option('--concurrency <n>', 'number of proxies tested in parallel', v => parseInt(v, 10), 5)
  .option('--window <n>', 'sliding window size', v => parseInt(v, 10), 5)
  .option('--once', 'run a single cycle and exit', false)
  .option('--loop', 'keep running on an interval', false)
  .option('--interval <sec>', 'loop interval seconds', v => parseInt(v, 10), 30)
  .option('--json', 'output JSON instead of a table', false)
  .option('--best-only', 'output only the top proxy after window smoothing', false)
  .option('--fast-fail', 'if first request fails, skip remaining runs for the proxy', false)
  .option('--http2', 'attempt HTTP/2 where supported', false)
  .option('--debug', 'print per-proxy attempt details', false)
  .option('--client <name>', 'http client: axios|undici', 'axios')
  .option('--serve', 'serve a live dashboard on localhost', false)
  .option('--port <n>', 'dashboard port', v => parseInt(v, 10), 8787)
  .option('--host <s>', 'dashboard host', '127.0.0.1')
  .option('--token <s>', 'optional bearer token for dashboard', '')
  .parse(process.argv);

const opts = program.opts();

function bail(msg, code = 1) {
  console.error(chalk.red(msg));
  process.exit(code);
}

function sortRows(rows) {
  return [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.medianMs ?? Infinity) - (b.medianMs ?? Infinity);
  });
}

// simple concurrency pool runner
async function withConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let i = 0, active = 0;
  return new Promise(resolve => {
    const next = () => {
      if (i >= items.length && active === 0) return resolve(results);
      while (active < limit && i < items.length) {
        const idx = i++;
        active++;
        Promise.resolve(worker(items[idx], idx))
          .then(v => (results[idx] = v))
          .catch(e => (results[idx] = { error: e }))
          .finally(() => { active--; next(); });
      }
    };
    next();
  });
}

let stop = false;
process.on('SIGINT', () => { stop = true; console.error('\n' + chalk.yellow('Stopping after current tasks...')); });
process.on('SIGTERM', () => { stop = true; console.error('\n' + chalk.yellow('Stopping after current tasks...')); });

async function main() {
  // basic validation
  if (opts.runs < 1) bail('Invalid --runs (must be >= 1)');
  if (opts.concurrency < 1) bail('Invalid --concurrency (must be >= 1)');
  if (opts.window < 1) bail('Invalid --window (must be >= 1)');
  if (!/^https?:\/\//i.test(opts.target)) bail('Target must be http(s) URL');
  if (!opts.once && !opts.loop) {
    console.error(chalk.yellow('Tip: pass --once or --loop (defaulting to --once).'));
    opts.once = true;
  }

  let proxies = [];
  try {
    proxies = await loadProxies(opts.proxies);
  } catch (e) {
    console.error(chalk.yellow(`Warning: failed to load proxies at startup: ${e.message}`));
  }

  const store = new SlidingWindowStore(opts.window);
  let cycle = 0;

  // optional: start dashboard if requested
  let broadcaster = null;
  if (opts.serve) {
    broadcaster = startDashboardServer({ host: opts.host, port: opts.port, token: opts.token || null, proxiesPath: opts.proxies });
  }

  do {
    cycle++;
    const started = Date.now();
    // attempt to reload proxies from disk so uploads from the dashboard take effect
    try {
      const reloaded = await loadProxies(opts.proxies);
      if (reloaded && reloaded.length) proxies = reloaded;
    } catch (e) {
      console.error(chalk.yellow(`Warning: failed to reload proxies: ${e.message}`));
    }
    if (!proxies.length) {
      console.error(chalk.yellow('No proxies available; sleeping and retrying...'));
      if (opts.once || stop) break;
      const waitSec = Math.max(0, opts.interval);
      console.error(chalk.gray(`Sleeping ${waitSec}s... (Ctrl+C to stop)`));
      for (let i = 0; i < waitSec; i++) {
        if (stop) break;
        await sleep(1000);
      }
      if (!opts.loop) break;
      continue;
    }
    console.error(chalk.cyan(`\nCycle ${cycle} — testing ${proxies.length} proxies...`));

    const results = await withConcurrency(proxies, opts.concurrency, async (proxyUrl) => {
      try {
        const metrics = await probeProxy({
          proxyUrl,
          target: opts.target,
          runs: opts.runs,
          timeoutMs: opts.timeout,
          http2: !!opts.http2,
          fastFail: !!opts.fastFail,
          client: opts.client,
        });

        if (opts.debug) {
          console.error(`[debug] [${opts.client}] ${proxyUrl} → ` +
            `succ=${metrics.successRate.toFixed(2)} ` +
            `median=${Number.isFinite(metrics.medianMs) ? Math.round(metrics.medianMs) : 'NaN'} ` +
            `p95=${Number.isFinite(metrics.p95Ms) ? Math.round(metrics.p95Ms) : 'NaN'}`);
        }

        store.push(proxyUrl, metrics);
        const agg = store.aggregated(proxyUrl);
        const score = scoreOf(agg);
        return { ...agg, score };
      } catch (e) {
        if (opts.debug) console.error(`[debug] ${proxyUrl} → probe error: ${e?.message || e}`);
        store.push(proxyUrl, { successRate: 0, medianMs: NaN, p95Ms: NaN });
        const agg = store.aggregated(proxyUrl);
        const score = scoreOf(agg);
        return { ...agg, score, error: e };
      }
    });

    const sorted = sortRows(results.filter(Boolean));
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.error(chalk.gray(`Cycle ${cycle} finished in ${elapsed}s`));

    if (broadcaster) {
      broadcaster.broadcast({
        cycle,
        timestamp: Date.now(),
        target: opts.target,
        window: opts.window,
        runs: opts.runs,
        interval: opts.interval,   
        rows: sorted.map(r => ({
          proxy: r.proxy,
          samples: r.samples,
          successRate: Number.isFinite(r.successRate) ? r.successRate : 0,
          medianMs: Number.isFinite(r.medianMs) ? Math.round(r.medianMs) : null,
          p95Ms: Number.isFinite(r.p95Ms) ? Math.round(r.p95Ms) : null,
          score: r.score,
        })),
      });
    }

    let output = sorted;
    if (opts.bestOnly) output = sorted.slice(0, 1);

    if (opts.json) {
      const payload = output.map(r => ({
        proxy: r.proxy,
        samples: r.samples,
        successRate: Number.isFinite(r.successRate) ? r.successRate : 0,
        medianMs: Number.isFinite(r.medianMs) ? Math.round(r.medianMs) : null,
        p95Ms: Number.isFinite(r.p95Ms) ? Math.round(r.p95Ms) : null,
        score: r.score,
      }));
      process.stdout.write(JSON.stringify(opts.bestOnly ? payload[0] : payload, null, 2) + '\n');
    } else {
      console.log(renderTable(output));
    }

    if (opts.once || stop) break;
    const waitSec = Math.max(0, opts.interval);
    console.error(chalk.gray(`Sleeping ${waitSec}s... (Ctrl+C to stop)`));
    for (let i = 0; i < waitSec; i++) {
      if (stop) break;
      await sleep(1000);
    }
  } while (opts.loop && !stop);

  process.exit(0);
}

main().catch(e => {
  console.error(chalk.red('Fatal error: ' + (e?.message || e)));
  process.exit(2);
});
