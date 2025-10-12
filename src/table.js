import Table from 'cli-table3';
import chalk from 'chalk';

function fmtPct(n) {
  if (!Number.isFinite(n)) return '-';
  return `${Math.round(n * 100)}%`;
}
function fmtMs(n) {
  if (!Number.isFinite(n)) return '-';
  return `${Math.round(n)}ms`;
}
function fmtScore(n) {
  if (!Number.isFinite(n)) return '-';
  return n.toFixed(3);
}

/** Render sorted rows to a pretty table */
export function renderTable(rows) {
  const t = new Table({
    head: ['#', 'Proxy', 'Succ', 'Median', 'p95', 'Score'],
    style: { head: ['cyan'] },
    colAligns: ['right', 'left', 'right', 'right', 'right', 'right'],
    wordWrap: true,
    wrapOnWordBoundary: false,
    colWidths: [4, 40, 6, 8, 8, 8],
  });

  rows.forEach((r, i) => {
    t.push([
      chalk.gray(String(i + 1)),
      r.proxy,
      fmtPct(r.successRate),
      fmtMs(r.medianMs),
      fmtMs(r.p95Ms),
      chalk.bold(fmtScore(r.score)),
    ]);
  });

  return t.toString();
}
