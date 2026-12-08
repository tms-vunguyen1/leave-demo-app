import { LABELS } from './labels';

import type { EvidenceLanguage } from './settings';
import type { EvidenceMeta } from './types';

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** A table cell must stay on one line and must not contain a raw pipe. */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
}

export function renderRunbook(meta: EvidenceMeta, language: EvidenceLanguage): string {
  const t = LABELS[language];
  const status = meta.status === 'passed' ? t.passed : t.failed;
  const lines = [
    `# ${t.runbook} — ${meta.tcId}`,
    '',
    meta.title,
    '',
    `| | |`,
    `|---|---|`,
    `| ${t.result} | **${status}** |`,
    `| ${t.feature} | ${cell(meta.slug)} |`,
    `| ${t.tags} | ${cell(meta.tags.join(' '))} |`,
    `| ${t.duration} | ${formatClock(meta.durationMs)} |`,
    `| ${t.video} | ${meta.video ? `[${meta.video}](./${meta.video})` : t.noVideo} |`,
    '',
  ];
  if (meta.error) lines.push(`**${t.error}:** ${cell(meta.error)}`, '');

  lines.push(`## ${t.steps}`, '', `| # | ${t.time} | ${t.step} | ${t.shots} |`, '|---|---|---|---|');
  meta.marks.forEach((mark, i) => {
    const shots = mark.shots.map((file) => `[${file}](./${file})`).join('<br>');
    lines.push(`| ${i + 1} | ${formatClock(mark.startMs)} | ${cell(mark.label)} | ${shots} |`);
  });

  if (meta.rerun) lines.push('', `## ${t.rerun}`, '', '```bash', meta.rerun, '```');
  lines.push('', `## ${t.note}`, '', t.noteText, '');
  return lines.join('\n');
}

export function renderIndex(metas: EvidenceMeta[], language: EvidenceLanguage): string {
  const t = LABELS[language];
  const sorted = [...metas].sort((a, b) => a.slug.localeCompare(b.slug) || a.tcId.localeCompare(b.tcId));
  const lines = [
    `# ${t.index}`,
    '',
    t.generatedFrom,
    '',
    `| ${t.testCase} | ${t.feature} | ${t.result} | ${t.duration} | ${t.video} | ${t.runbookLink} |`,
    '|---|---|---|---|---|---|',
  ];
  for (const meta of sorted) {
    const dir = `./${meta.slug}/${meta.tcId}`;
    const status = meta.status === 'passed' ? t.passed : t.failed;
    const video = meta.video ? `[mp4](${dir}/${meta.video})` : '—';
    lines.push(
      `| ${cell(meta.tcId)} — ${cell(meta.title.replace(/^TC-[\w-]+?-\d{3}:\s*/, ''))} | ${cell(meta.slug)} | ${status} | ${formatClock(meta.durationMs)} | ${video} | [${t.runbookLink}](${dir}/${meta.tcId}-runbook.md) |`
    );
  }
  lines.push('');
  return lines.join('\n');
}
