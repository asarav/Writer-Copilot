import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const runsDirectory = path.resolve(root, "fixtures/generated/perf-runs");
const output = path.resolve(root, "fixtures/generated/perf-summary.json");

const runs = readdirSync(runsDirectory)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => JSON.parse(readFileSync(path.join(runsDirectory, name), "utf8")));

if (runs.length === 0) {
  console.error("No performance runs found. Run the perf spec first.");
  process.exit(1);
}

const number = (value) => Number(value.toFixed(2));
const median = (values) => {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

function summarise(metric, values) {
  return {
    metric,
    median: number(median(values)),
    worst: number(Math.max(...values)),
    runs: values.map(number),
  };
}

const typingLabels = runs[0].typing.map((entry) => entry.label);
const summary = {
  generatedAt: new Date().toISOString(),
  runCount: runs.length,
  machine: runs[0].machine,
  corpus: runs[0].corpus,
  metrics: [
    summarise(
      "loadMs",
      runs.map((run) => run.loadMs),
    ),
    ...typingLabels.map((label) =>
      summarise(
        `${label}.median`,
        runs.map((run) => run.typing.find((entry) => entry.label === label)?.median ?? 0),
      ),
    ),
    ...typingLabels.map((label) =>
      summarise(
        `${label}.worstKeystroke`,
        runs.map((run) => run.typing.find((entry) => entry.label === label)?.worst ?? 0),
      ),
    ),
    summarise(
      "autosaveMs",
      runs.map((run) => run.autosaveMs),
    ),
    summarise(
      "switchMs",
      runs.map((run) => run.switchMs),
    ),
    summarise(
      "historyMs",
      runs.map((run) => run.historyMs),
    ),
    summarise(
      "usedHeapMb",
      runs.map((run) => run.usedHeapMb),
    ),
  ],
};

writeFileSync(output, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
console.log(JSON.stringify(summary, null, 2));
