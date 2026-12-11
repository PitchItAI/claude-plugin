// The summary printed for each scenario and saved in summary.txt.
import { money, plural } from './util.mjs';

// Why a run did not pass: its setup error and every failed check.
function whyNot(r) {
  const failed = r.checks.filter(c => !c.ok).map(c => `${c.name}: ${c.detail}`);
  return [r.status === 'SETUP ERROR' ? r.error : '', ...failed].filter(Boolean).join('; ');
}

export function formatReport(sc, kind, results, outDir) {
  const lines = [`${sc.name.padEnd(28)} ${kind.padEnd(8)} ${results.length} ${plural(results.length, 'run')}`];
  results.forEach((r, i) => {
    const why = whyNot(r);
    lines.push(`run ${i + 1}  ${r.status}${why ? `  ${why}` : ''}`);
  });

  // How many runs passed each check, among the runs that got that far.
  const names = [...new Set(results.flatMap(r => r.checks.map(c => c.name)))];
  if (names.length) {
    lines.push('', `${'check'.padEnd(22)}passed`);
    for (const name of names) {
      const ran = results.map(r => r.checks.find(c => c.name === name)).filter(Boolean);
      lines.push(`${name.padEnd(22)}${ran.filter(c => c.ok).length}/${ran.length}`);
    }
  }

  const cost = results.reduce((sum, r) => sum + r.cost, 0);
  lines.push(`cost: ${money(cost)}`, `transcripts: ${outDir}`);
  return lines.join('\n');
}
