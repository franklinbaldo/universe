import { runCoreVerificationSuite } from '../src/testing/coreVerificationSuite';

async function main() {
  console.log('Running Bayesian Universe Web Lab — Core Verification Suite\n');
  const results = await runCoreVerificationSuite();
  let failed = 0;

  for (const r of results) {
    const status = r.passed ? 'PASS' : 'FAIL';
    if (!r.passed) failed++;
    console.log(`[${status}] (${r.suite}) ${r.name} — ${r.durationMs.toFixed(2)} ms`);
    console.log(`       ${r.detail}`);
  }

  console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
