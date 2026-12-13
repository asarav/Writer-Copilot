import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "../..");

function argument(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const targetWords = Number(argument("words", "130000"));
const chapterCount = Number(argument("chapters", "26"));
const seed = Number(argument("seed", "20261213"));
const output = path.resolve(
  repositoryRoot,
  argument("output", "fixtures/generated/130k-manuscript.json"),
);

if (!Number.isInteger(targetWords) || targetWords < 1) {
  console.error("--words must be a positive integer.");
  process.exit(1);
}
if (!Number.isInteger(chapterCount) || chapterCount < 1) {
  console.error("--chapters must be a positive integer.");
  process.exit(1);
}

const vocabulary = `
the a an and or but if while when where before after because through between beneath
above under over into onto from toward against across along around behind beyond
Mara Elias Ivo Sera Tomas Nia the keeper the harbour the lighthouse the tide the salt
the boat the map the road the house the window the door the kitchen the garden the cliff
morning evening night dawn dusk winter spring summer autumn rain wind fog snow light dark
water stone wood glass paper ink brass iron rope canvas sail rope keel deck mast
walked waited watched listened remembered forgot found lost carried opened closed turned
said asked answered whispered called wrote drew traced measured believed doubted hoped feared
quiet careful restless patient stubborn tender sharp hollow bright dim cold warm
slowly suddenly already still almost nearly barely again once twice never always
one two three four five six seven eight nine ten twenty hundred
`
  .trim()
  .split(/\s+/);

function mulberry32(initialSeed) {
  let state = initialSeed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(seed);

function pick(list) {
  return list[Math.floor(random() * list.length)];
}

function sentence(minWords, maxWords) {
  const length = minWords + Math.floor(random() * (maxWords - minWords + 1));
  const words = Array.from({ length }, () => pick(vocabulary));
  const text = words.join(" ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

const chapterNames = [
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
  "Twenty",
  "Twenty-One",
  "Twenty-Two",
  "Twenty-Three",
  "Twenty-Four",
  "Twenty-Five",
  "Twenty-Six",
  "Twenty-Seven",
  "Twenty-Eight",
  "Twenty-Nine",
  "Thirty",
];

const wordsPerChapter = Math.ceil(targetWords / chapterCount);
const chapters = [];
let writtenWords = 0;

for (let chapterIndex = 0; chapterIndex < chapterCount; chapterIndex += 1) {
  const remaining = targetWords - writtenWords;
  const remainingChapters = chapterCount - chapterIndex;
  const chapterTarget = Math.max(1, Math.min(remaining, Math.ceil(remaining / remainingChapters)));
  const paragraphs = [];
  let chapterWords = 0;

  while (chapterWords < chapterTarget) {
    const sentenceCount = 2 + Math.floor(random() * 4);
    const paragraphWords = [];
    for (let sentenceIndex = 0; sentenceIndex < sentenceCount; sentenceIndex += 1) {
      const remainingInParagraph = chapterTarget - chapterWords - paragraphWords.length;
      if (remainingInParagraph <= 0) break;
      const words =
        remainingInParagraph < 8
          ? sentence(1, remainingInParagraph)
          : sentence(8, Math.min(22, remainingInParagraph));
      paragraphWords.push(...words.split(/\s+/));
    }
    if (paragraphWords.length === 0) break;
    const text = paragraphWords.join(" ");
    paragraphs.push({
      type: "paragraph",
      content: [{ type: "text", text }],
    });
    chapterWords += paragraphWords.length;
    writtenWords += paragraphWords.length;
  }

  const name = chapterNames[chapterIndex] ?? String(chapterIndex + 1);
  chapters.push({
    id: `chapter-${String(chapterIndex + 1).padStart(3, "0")}`,
    title: `Chapter ${name}`,
    wordCount: chapterWords,
    document: { type: "doc", content: paragraphs },
  });
}

const corpus = {
  format: "writer-copilot-perf-corpus",
  version: 1,
  seed,
  targetWords,
  actualWords: writtenWords,
  chapterCount: chapters.length,
  wordsPerChapter,
  generatedBy: "scripts/fixtures/generate-manuscript.mjs",
  chapters,
};

const serialized = `${JSON.stringify(corpus, null, 2)}\n`;
const hash = createHash("sha256").update(serialized).digest("hex");

mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(output, serialized, "utf8");

console.log(`Wrote ${writtenWords.toLocaleString()} words across ${chapters.length} chapters.`);
console.log(`SHA-256 ${hash}`);
console.log(path.relative(repositoryRoot, output));
