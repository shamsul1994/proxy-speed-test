# proxy-tester

A fast, lightweight Node.js CLI that benchmarks HTTP/HTTPS/SOCKS5 proxies for latency and reliability, then ranks them with an in-memory sliding window.

Requires Node.js 18+

---

## Install

```bash
npm install -g proxy-tester
# or run directly
npx proxy-tester --proxies ./examples/proxies.txt --once
```

---

## Options

| Flag | Description | Default |
|------|--------------|----------|
| `--proxies <path>` | Path to proxies file *(required)* | — |
| `--target <url>` | Target URL to GET | `https://www.google.com/generate_204` |
| `--runs <n>` | Requests per proxy per cycle | `3` |
| `--timeout <ms>` | Per-request timeout | `3000` |
| `--concurrency <n>` | Proxies tested in parallel | `5` |
| `--window <n>` | Sliding window size | `5` |
| `--once` | Run a single cycle and exit | — |
| `--loop` | Keep running on an interval | — |
| `--interval <sec>` | Loop interval seconds | `30` |
| `--json` | Output JSON instead of table | — |
| `--best-only` | Output only top proxy | — |
| `--fast-fail` | Skip remaining runs if first fails | — |
| `--debug` | Print per-proxy attempt details | — |
| `--client <name>` | HTTP client: axios|undici | `axios` |

---

## Example `proxies.txt`

```text
# One proxy per line
http://user:pass@1.2.3.4:8080
https://user:pass@5.6.7.8:443
socks5://user:pass@9.10.11.12:1080
```

---

## Examples

### Run once (table output)
```bash
npx proxy-tester --proxies ./examples/proxies.txt --once
```

### JSON output
```bash
npx proxy-tester --proxies ./examples/proxies.txt --json --once > results.json
```

### Continuous loop
```bash
npx proxy-tester --proxies ./proxies.txt --loop --interval 60
```

### Show only the best proxy
```bash
npx proxy-tester --proxies ./proxies.txt --once --best-only --json
```

### Debug mode
```bash
npx proxy-tester --proxies ./proxies.txt --once --debug
```

---

## Output

**Table**
```
#  Proxy                                   Succ  Median  p95   Score
1  http://1.2.3.4:8080                     100%   65ms   88ms  0.954
2  socks5://9.10.11.12:1080                90%   92ms  135ms  0.871
```

**JSON**
```json
[
  {
    "proxy": "http://1.2.3.4:8080",
    "successRate": 1,
    "medianMs": 65,
    "p95Ms": 88,
    "score": 0.954
  }
]
```

---

## Exit Codes

| Code | Meaning |
|------|----------|
| `0` | Success |
| `1` | Invalid args / file read error |
| `2` | Runtime or network fatal error |


Tip: For testing private APIs, use a small 2xx endpoint like `https://httpbin.org/status/204` for quick success detection.
