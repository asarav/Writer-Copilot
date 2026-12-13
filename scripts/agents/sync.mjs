import { syncGenerated } from "./lib.mjs";

const check = process.argv.includes("--check");
const { expected, problems } = syncGenerated({ check });

if (check) {
  if (problems.length > 0) {
    console.error("Agent adapters are out of date:");
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error("Run `pnpm agents:sync` and commit the result.");
    process.exit(1);
  }
  console.log(`Agent adapters are current (${expected.size} generated files).`);
} else {
  console.log(`Synced ${expected.size} agent adapter files.`);
}
