import fs from 'node:fs';
import path from 'node:path';

const reportPath = path.resolve('playwright-report', 'results.json');
if (!fs.existsSync(reportPath)) {
  console.log('Playwright JSON report not found at playwright-report/results.json.');
  process.exit(0);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
} catch (error) {
  console.log(`Could not parse Playwright JSON report: ${error.message}`);
  process.exit(0);
}

const projectNames = new Map();
for (const project of report.config?.projects || []) {
  projectNames.set(project.id, project.name);
  if (project.name) projectNames.set(project.name, project.name);
}

const byProject = new Map();
const failedTests = [];
function bucket(projectName) {
  const name = projectName || 'unknown';
  if (!byProject.has(name)) byProject.set(name, { passed: 0, failed: 0, skipped: 0, flaky: 0, total: 0 });
  return byProject.get(name);
}

function visitSuite(suite, titlePath = []) {
  const nextPath = suite.title ? [...titlePath, suite.title] : titlePath;
  for (const spec of suite.specs || []) {
    for (const test of spec.tests || []) {
      const projectName =
        test.projectName ||
        projectNames.get(test.projectId) ||
        projectNames.get(String(test.projectId)) ||
        'unknown';
      const entry = bucket(projectName);
      entry.total += 1;
      if (test.status === 'skipped') entry.skipped += 1;
      else if (test.status === 'unexpected') {
        entry.failed += 1;
        failedTests.push(`${projectName} › ${[...nextPath, spec.title].filter(Boolean).join(' › ')}`);
      } else if (test.status === 'flaky') {
        entry.passed += 1;
        entry.flaky += 1;
      } else entry.passed += 1;
    }
  }
  for (const child of suite.suites || []) visitSuite(child, nextPath);
}

for (const suite of report.suites || []) visitSuite(suite);

const totals = { passed: 0, failed: 0, skipped: 0, flaky: 0, total: 0 };
const lines = [];
for (const [name, counts] of [...byProject.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  totals.passed += counts.passed;
  totals.failed += counts.failed;
  totals.skipped += counts.skipped;
  totals.flaky += counts.flaky;
  totals.total += counts.total;
  lines.push(`- ${name}: passed=${counts.passed}, failed=${counts.failed}, skipped=${counts.skipped}${counts.flaky ? `, flaky=${counts.flaky}` : ''} (total=${counts.total})`);
}
lines.push(`- TOTAL: passed=${totals.passed}, failed=${totals.failed}, skipped=${totals.skipped}${totals.flaky ? `, flaky=${totals.flaky}` : ''} (total=${totals.total})`);
if (failedTests.length > 0) {
  lines.push('', 'Failed tests:');
  for (const name of failedTests) lines.push(`- ${name}`);
}

console.log('Playwright browser test results:');
for (const line of lines) console.log(line);

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `## Playwright browser test results\n\n${lines.join('\n')}\n\n`,
  );
}
