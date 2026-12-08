#!/usr/bin/env node
const fs = require('fs');

const cheerio = require('cheerio');

function cleanHtml(html) {
  const $ = cheerio.load(html, { decodeEntities: false });

  $('script, style').remove();
  $('head, meta, link').remove();

  $('*')
    .addBack()
    .contents()
    .each((_, node) => {
      if (node.type === 'comment') $(node).remove();
    });

  $('svg').empty();

  return $.html();
}

function formatSize(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function main() {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outPath = outIdx !== -1 ? args[outIdx + 1] : null;
  const rest = outIdx !== -1 ? args.filter((_, i) => i !== outIdx && i !== outIdx + 1) : args;
  const positional = rest[0];

  const label = positional || '<stdin>';
  const original = positional ? fs.readFileSync(positional, 'utf8') : fs.readFileSync(0, 'utf8');
  const cleaned = cleanHtml(original);

  const targetPath = outPath || positional || null;
  if (targetPath) {
    fs.writeFileSync(targetPath, cleaned, 'utf8');
  } else {
    process.stdout.write(cleaned);
  }

  const before = Buffer.byteLength(original, 'utf8');
  const after = Buffer.byteLength(cleaned, 'utf8');
  const reductionPct = before > 0 ? (((before - after) / before) * 100).toFixed(1) : '0.0';
  const sign = Number(reductionPct) >= 0 ? '-' : '+';
  process.stderr.write(
    `[clean-html-snapshot] ${label}: ${formatSize(before)} → ${formatSize(after)} (${sign}${Math.abs(reductionPct)}%)\n`
  );
}

main();
