import { readFile, appendFile } from 'node:fs/promises';
import { relative } from 'node:path';

const [kind, path] = process.argv.slice(2);
const report = JSON.parse(await readFile(path, 'utf8'));
let summary;
if (kind === 'coverage') {
  const metrics = ['statements', 'branches', 'functions', 'lines'];
  const angular = JSON.parse(await readFile('angular.json', 'utf8'));
  const thresholds = angular.projects['party-cards'].architect.test.options.coverageThresholds;
  summary = '## Unit coverage\n\n| Metric | Actual | Minimum |\n| --- | ---: | ---: |\n';
  for (const metric of metrics) {
    const value = report.total[metric].pct;
    if (!Number.isFinite(value)) throw new Error(`Invalid coverage metric ${metric}.`);
    summary += `| ${metric} | ${value}% | ${thresholds[metric]}% |\n`;
  }
} else if (kind === 'eslint') {
  let errors = 0;
  let warnings = 0;
  for (const file of report) {
    errors += file.errorCount;
    warnings += file.warningCount;
    for (const message of file.messages) {
      const filename = `web/${relative(process.cwd(), file.filePath).replaceAll('\\', '/')}`;
      const text = message.message
        .replaceAll('%', '%25')
        .replaceAll('\r', '%0D')
        .replaceAll('\n', '%0A');
      console.log(
        `::${message.severity === 2 ? 'error' : 'warning'} file=${filename},line=${message.line ?? 1},col=${message.column ?? 1}::${text}`,
      );
    }
  }
  summary = `## ESLint\n\n${errors} errors; ${warnings} warnings.\n`;
} else if (kind === 'audit') {
  summary = `## Dependency audit\n\n\`\`\`json\n${JSON.stringify(report.metadata?.vulnerabilities ?? report.error, null, 2)}\n\`\`\`\n`;
} else {
  throw new Error(`Unknown summary kind: ${kind}.`);
}
console.log(summary);
if (process.env['GITHUB_STEP_SUMMARY'])
  await appendFile(process.env['GITHUB_STEP_SUMMARY'], summary);
