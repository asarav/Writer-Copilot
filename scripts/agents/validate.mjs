import { syncGenerated, validateCanonical } from "./lib.mjs";

const problems = validateCanonical();
const { expected, problems: staleProblems } = syncGenerated({ check: true });
problems.push(...staleProblems);

if (problems.length > 0) {
  console.error("Agent configuration is invalid:");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error("Run `pnpm agents:sync` to refresh generated adapters.");
  process.exit(1);
}

console.log(`Agent configuration is valid (${expected.size} generated files checked).`);
