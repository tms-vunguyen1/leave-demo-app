/**
 * Excel writer for scripts/run-report.js. One workbook, regenerated from test-history/history/*.json:
 *   Summary  screen × period (Pass / Fail / Skip / Not executed / Total TC), newest period on the right,
 *            then Sub total and coverage
 *   Details  every TC of docs/scenarios with its outcome in the newest period
 *   Compare  newest period against the previous one
 *   Run history  one row per period: when, scope, environment, commits
 *
 * Look: no gridlines, thin light-blue borders on every table, a light-blue header row on every table.
 */

const fs = require('fs');

const ExcelJS = require('exceljs');

const COLOR = {
  ink: 'FF24364B', // body text
  muted: 'FF6F8AA5', // notes, N/A, empty states
  line: 'FFB7CDE2', // table borders
  head: 'FFBFD9F0', // table header (light blue)
  head2: 'FFDCEBF8', // second header row (count labels)
  headText: 'FF1F4E79', // text on the header
  accent: 'FF2F6DA3', // titles
  soft: 'FFEAF2FA', // sub total, coverage labels
  band: 'FFF5F9FD', // zebra rows on long tables
  warn: 'FFA94442', // warnings
};
const STATUS_STYLE = {
  PASS: { fill: 'FFE3F1E6', font: 'FF2E6B3F' },
  FAIL: { fill: 'FFF9E0E0', font: 'FF9B2C2C' },
  SKIP: { fill: 'FFFFF3D6', font: 'FF8A6212' },
  'NOT EXECUTED': { fill: 'FFEDEFF2', font: 'FF5F6B7A' },
};
const LINE = { style: 'thin', color: { argb: COLOR.line } };
const BORDER = { top: LINE, left: LINE, bottom: LINE, right: LINE };
const FONT = { name: 'Calibri', size: 10, color: { argb: COLOR.ink } };
const CENTER = { horizontal: 'center', vertical: 'middle', wrapText: true };
const COUNT_KEYS = ['pass', 'fail', 'skip', 'notexec', 'total'];
const COUNT_LABELS = ['Pass', 'Fail', 'Skip', 'Not executed', 'Number of test cases'];
const FIXED_COLUMNS = 2; // No, Screen

const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

/** A sheet without gridlines; `view` adds freeze panes. */
function newSheet(wb, name, view = {}) {
  return wb.addWorksheet(name, { views: [{ showGridLines: false, ...view }] });
}

function styleHeader(row, argb = COLOR.head) {
  row.eachCell((cell) => {
    cell.fill = fill(argb);
    cell.font = { ...FONT, bold: true, color: { argb: COLOR.headText } };
    cell.alignment = CENTER;
    cell.border = BORDER;
  });
}

/**
 * Body row of a table: border on every cell, vertical centre. `left` lists the columns aligned left
 * (the rest are centred); `wrap` the columns whose text may wrap; `band` fills the row lightly.
 */
function styleBody(row, { left = [], wrap = [], band = false } = {}) {
  row.eachCell({ includeEmpty: true }, (cell, col) => {
    cell.font = { ...FONT, ...(cell.font || {}) };
    cell.border = BORDER;
    cell.alignment = {
      vertical: 'middle',
      horizontal: left.includes(col) ? 'left' : 'center',
      wrapText: wrap.includes(col),
    };
    if (band) cell.fill = fill(COLOR.band);
  });
}

function statusLabel(status) {
  // The Note column says why a TC was not executed.
  return status === 'notexec' ? 'NOT EXECUTED' : String(status).toUpperCase();
}

function styleStatus(cell, label) {
  const s = STATUS_STYLE[label];
  if (!s) return;
  cell.fill = fill(s.fill);
  cell.font = { ...FONT, bold: true, color: { argb: s.font } };
}

function shortSha(sha) {
  return sha ? sha.slice(0, 8) : 'unknown';
}

function appCommits(period) {
  return (
    ((period.commits && period.commits.apps) || []).map((x) => `${x.repo}@${shortSha(x.sha)}`).join(', ') || 'unknown'
  );
}

function buildSummary(wb, periods, h) {
  const ws = newSheet(wb, 'Summary', { state: 'frozen', xSplit: FIXED_COLUMNS, ySplit: 2 });
  const perPeriod = periods.map((p) => h.screensOf(p));
  const groupStart = (i) => FIXED_COLUMNS + 1 + i * COUNT_KEYS.length;

  // Header rows: period titles (merged over the count columns) above the count labels.
  const top = ['No', 'Screen'];
  const sub = ['', ''];
  periods.forEach((p) => {
    top.push(`${h.periodTitle(p)}\n${p.scope}`, '', '', '', '');
    sub.push(...COUNT_LABELS);
  });
  const r1 = ws.addRow(top);
  const r2 = ws.addRow(sub);
  ['A', 'B'].forEach((col) => ws.mergeCells(`${col}1:${col}2`));
  periods.forEach((_, i) => ws.mergeCells(1, groupStart(i), 1, groupStart(i) + COUNT_KEYS.length - 1));
  styleHeader(r1);
  styleHeader(r2, COLOR.head2);
  r1.height = 34;
  r2.height = 30;

  // Screens in a stable order (by slug); display name from the newest period that has the screen.
  const slugs = [...new Set(perPeriod.flatMap((m) => [...m.keys()]))].sort();
  slugs.forEach((slug, index) => {
    const display = [...perPeriod]
      .reverse()
      .map((m) => m.get(slug))
      .find(Boolean).feature;
    const cells = [index + 1, display];
    perPeriod.forEach((m) => {
      const s = m.get(slug);
      COUNT_KEYS.forEach((k) => cells.push(s ? s.counts[k] : 'N/A'));
    });
    const row = ws.addRow(cells);
    styleBody(row, { left: [2] });
    row.eachCell((cell) => {
      if (cell.value === 'N/A') cell.font = { ...FONT, color: { argb: COLOR.muted } };
    });
  });

  // Sub total + coverage per period. "N/A" cells count as 0 in the sum.
  const totals = periods.map((p) => h.countOf(p.tcs));
  const subtotal = ['', 'Sub total'];
  totals.forEach((t) => COUNT_KEYS.forEach((k) => subtotal.push(t[k])));
  const sRow = ws.addRow(subtotal);
  styleBody(sRow, { left: [2] });
  sRow.eachCell((cell) => {
    cell.fill = fill(COLOR.soft);
    cell.font = { ...FONT, bold: true };
  });

  ws.addRow([]);
  const coverageRow = (label, fn) => {
    const row = ws.addRow(['', label]);
    totals.forEach((t, i) => {
      const col = groupStart(i);
      row.getCell(col).value = fn(t);
      ws.mergeCells(row.number, col, row.number, col + COUNT_KEYS.length - 1);
    });
    styleBody(row, { left: [2] });
    row.eachCell((cell) => {
      cell.fill = fill(COLOR.soft);
      cell.font = { ...FONT, bold: true };
    });
  };
  coverageRow('Execution coverage', h.executionCoverage);
  coverageRow('Test successful coverage', h.successCoverage);

  ws.addRow([]);
  ws.addRow(['', 'Notes']).getCell(2).font = { ...FONT, bold: true };
  const notes = [
    'Execution coverage = (Pass + Fail) / Number of test cases (share of TC that were executed).',
    'Test successful coverage = Pass / Number of test cases.',
    'Number of test cases = every TC in docs/scenarios/.',
    'Skip = the TC was run, but the test stopped without a pass or fail verdict (for example, a precondition was not met).',
    'Not executed = The TC was not run and has no test result. The reason is provided in the Note column of the Details sheet, such as no test code, @manual / @skip / @example tags, or exclusion from the current run (e.g. only @smoke tests were run).',
    'N/A = the screen did not exist in that period.',
  ];
  // Wrapped inside column B: text spilling to the right would be cut off by the frozen panes. Excel
  // does not size a generated row to its wrapped text, so the height is estimated from the length.
  const NOTE_CHARS_PER_LINE = 52;
  for (const text of notes) {
    const row = ws.addRow(['', text]);
    row.getCell(2).font = { ...FONT, size: 9, italic: true, color: { argb: COLOR.muted } };
    row.getCell(2).alignment = { vertical: 'top', wrapText: true };
    row.height = Math.ceil(text.length / NOTE_CHARS_PER_LINE) * 12.5 + 3;
  }

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 46;
  for (let c = FIXED_COLUMNS + 1; c <= FIXED_COLUMNS + periods.length * COUNT_KEYS.length; c++)
    ws.getColumn(c).width = 10;
}

function buildDetails(wb, latest) {
  const ws = newSheet(wb, 'Details', { state: 'frozen', ySplit: 1 });
  ws.addRow(['Slug', 'Screen', 'TC ID', 'Title', 'Type', 'Status', 'Note']);
  styleHeader(ws.getRow(1));
  ws.getRow(1).height = 24;
  const rows = [...latest.tcs].sort((a, b) => a.slug.localeCompare(b.slug) || a.id.localeCompare(b.id));
  rows.forEach((tc, i) => {
    const label = statusLabel(tc.status);
    const row = ws.addRow([tc.slug, tc.feature, tc.id, tc.title, tc.type, label, tc.note]);
    styleBody(row, { left: [1, 2, 3, 4, 7], band: i % 2 === 1 });
    styleStatus(row.getCell(6), label);
  });
  for (const o of latest.orphans || []) {
    const row = ws.addRow([
      o.slug,
      o.feature,
      o.id,
      o.name,
      '—',
      statusLabel(o.status),
      'not in docs/scenarios (not counted in totals)',
    ]);
    styleBody(row, { left: [1, 2, 3, 4, 7] });
    row.eachCell((cell) => (cell.font = { ...FONT, italic: true, color: { argb: COLOR.muted } }));
  }
  ws.autoFilter = { from: 'A1', to: `G${ws.rowCount}` };
  [26, 36, 24, 60, 11, 16, 44].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function buildCompare(wb, cmp, h) {
  const ws = newSheet(wb, 'Compare');
  if (!cmp) {
    ws.addRow(['This is the first period — nothing to compare with yet.']).getCell(1).font = {
      ...FONT,
      italic: true,
      color: { argb: COLOR.muted },
    };
    return;
  }
  ws.addRow([`${h.periodTitle(cmp.a)}  →  ${h.periodTitle(cmp.b)}`]).getCell(1).font = {
    ...FONT,
    bold: true,
    size: 14,
    color: { argb: COLOR.accent },
  };
  ws
    .addRow([
      `Compared on ${cmp.commonTotal} TC executed in both periods. Left out: ${cmp.excludedFromA} of the earlier and ${cmp.excludedFromB} of the later period (not executed, or only in one period).`,
    ])
    .getCell(1).font = { ...FONT, size: 9, italic: true, color: { argb: COLOR.muted } };
  for (const note of cmp.notes) ws.addRow([`⚠ ${note}`]).getCell(1).font = { ...FONT, color: { argb: COLOR.warn } };
  ws.addRow([]);

  // Counts: one row per result, the two periods side by side.
  styleHeader(ws.addRow(['Result', h.periodTitle(cmp.a), h.periodTitle(cmp.b), 'Change']));
  for (const [label, k] of [
    ['Pass', 'pass'],
    ['Fail', 'fail'],
    ['Skip', 'skip'],
  ]) {
    const d = cmp.countsB[k] - cmp.countsA[k];
    const row = ws.addRow([label, cmp.countsA[k], cmp.countsB[k], d > 0 ? `+${d}` : String(d)]);
    styleBody(row, { left: [1] });
    row.getCell(1).font = { ...FONT, bold: true };
  }
  ws.addRow([]);

  const section = (title, items) => {
    ws.addRow([`${title} (${items.length})`]).getCell(1).font = {
      ...FONT,
      bold: true,
      size: 11,
      color: { argb: COLOR.accent },
    };
    if (!items.length) {
      ws.addRow(['None']).getCell(1).font = { ...FONT, italic: true, color: { argb: COLOR.muted } };
      ws.addRow([]);
      return;
    }
    styleHeader(ws.addRow(['TC ID', 'Title', 'Slug', 'Change']));
    items.forEach((x, i) => {
      const row = ws.addRow([x.b.id, x.b.title, x.b.slug, `${statusLabel(x.a.status)} → ${statusLabel(x.b.status)}`]);
      styleBody(row, { left: [1, 2, 3], band: i % 2 === 1 });
    });
    ws.addRow([]);
  };
  section('Newly FAIL', cmp.newFail);
  section('FAIL → PASS', cmp.fixed);
  section('Still FAIL', cmp.stillFail);
  if (cmp.failToSkip.length) section('FAIL → SKIP', cmp.failToSkip);
  if (cmp.passToSkip.length) section('PASS → SKIP', cmp.passToSkip);
  [26, 56, 26, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function buildHistory(wb, periods, h) {
  const ws = newSheet(wb, 'Run history', { state: 'frozen', ySplit: 1 });
  ws.addRow([
    'Period',
    'Label',
    'Recorded at',
    'Scope',
    'Environment',
    'Website',
    'API',
    'Test commit',
    'App commit',
    'Run started',
    'Run ended',
    'Total TC',
    'Executed (Pass + Fail)',
    'Warnings',
  ]);
  styleHeader(ws.getRow(1));
  ws.getRow(1).height = 24;
  periods.forEach((p, i) => {
    const k = h.countOf(p.tcs);
    const env = p.environment || {};
    const test = (p.commits && p.commits.test) || {};
    const row = ws.addRow([
      p.id,
      p.label || '',
      p.createdAt,
      p.scope,
      env.name || 'unknown',
      env.websiteUrl || '',
      env.apiUrl || '',
      `${shortSha(test.sha)}${test.dirty ? ' (dirty)' : ''}${p.commits && p.commits.atReportTime ? ' (at report time)' : ''}`,
      appCommits(p),
      (p.run && p.run.startedAt) || '',
      (p.run && p.run.endedAt) || '',
      k.total,
      k.pass + k.fail,
      (p.warnings || []).join(' | '),
    ]);
    styleBody(row, { left: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14], wrap: [14], band: i % 2 === 1 });
  });
  [22, 14, 26, 16, 14, 28, 28, 18, 28, 26, 26, 10, 10, 80].forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

async function writeWorkbook(file, periods, { comparison, helpers }) {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  buildSummary(wb, periods, helpers);
  buildDetails(wb, periods[periods.length - 1]);
  buildCompare(wb, comparison, helpers);
  buildHistory(wb, periods, helpers);
  // Write beside the target and rename, so a failure never leaves a truncated summary.xlsx behind.
  const temp = `${file}.tmp`;
  try {
    await wb.xlsx.writeFile(temp);
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

module.exports = { writeWorkbook };
