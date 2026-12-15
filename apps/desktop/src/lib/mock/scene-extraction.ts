import type {
  ArchivedDocumentSummary,
  DocumentSummary,
  ListSceneEventProposalsInput,
  NarrativeFrame,
  NarrativeEvent,
  ProposalTitleBasis,
  RevisionSummary,
  Scene,
  SceneEventProposal,
  SceneEventProposalCounts,
  SceneEventProposalKind,
  SceneEventProposalList,
  ScanSceneEventProposalsResult,
} from "@writer-copilot/contracts";
import { IpcError } from "@/lib/errors";

const MAX_EXCERPT = 500;
const MAX_EVENT = 240;
const MIN_EVENT = 12;
const EVENT_VERBS = [
  "arrived",
  "departed",
  "left",
  "died",
  "killed",
  "married",
  "buried",
  "found",
  "lost",
  "stole",
  "gave",
  "took",
  "opened",
  "closed",
  "began",
  "ended",
  "returned",
  "escaped",
  "rescued",
  "attacked",
  "surrendered",
  "agreed",
  "refused",
  "promised",
  "betrayed",
  "met",
  "fought",
  "won",
  "built",
  "burned",
  "destroyed",
  "moved",
  "sold",
  "bought",
];
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

interface ExtractionEvidence {
  id: string;
  documentId: string;
  revisionId: string;
  blockIndex: number;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
  excerptHash: string;
  createdAt: string;
}

interface ExtractionScene {
  id: string;
  documentId: string;
  revisionId: string;
  startBlock: number;
  endBlock: number;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  storyOrder: number | null;
  revealOrder: number | null;
  manuscriptOrder: number | null;
  reviewStatus: Scene["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  participantEntityIds: string[];
}

interface ExtractionEvent {
  id: string;
  title: string;
  summary: string;
  frameId: string;
  timelineId: string | null;
  locationEntityId: string | null;
  timeLabel: string | null;
  validFrom: string | null;
  validTo: string | null;
  storyOrder: number | null;
  revealOrder: number | null;
  manuscriptOrder: number | null;
  reviewStatus: NarrativeEvent["reviewStatus"];
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  archivedAt: string | null;
  participantEntityIds: string[];
  sceneIds: string[];
  evidence: ExtractionEvidence[];
}

export interface ExtractionProject {
  documents: DocumentSummary[];
  archived: ArchivedDocumentSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  narrativeFrames: NarrativeFrame[];
  scenes: ExtractionScene[];
  events: ExtractionEvent[];
  sceneProposals: SceneEventProposal[];
  eventProposals: SceneEventProposal[];
}

function newId(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

function nodeText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as { text?: unknown; content?: unknown };
  if (typeof record.text === "string") return record.text;
  if (Array.isArray(record.content)) return record.content.map(nodeText).join("");
  return "";
}

function blocks(contentJson: string): Array<{ type: string; text: string }> {
  try {
    const parsed = JSON.parse(contentJson) as { content?: unknown };
    if (!Array.isArray(parsed.content)) return [];
    return parsed.content.map((node) => {
      const record = node as { type?: unknown };
      return {
        type: typeof record.type === "string" ? record.type : "paragraph",
        text: nodeText(node),
      };
    });
  } catch {
    return [];
  }
}

function isDivider(block: { type: string; text: string }): boolean {
  return (
    block.type === "paragraph" &&
    ["***", "* * *", "---", "# # #"].includes(block.text.split(/\s+/).join(" ").trim())
  );
}

function sentenceRanges(text: string): Array<[number, number]> {
  const chars = [...text];
  const ranges: Array<[number, number]> = [];
  let start = 0;
  let index = 0;
  const push = (from: number, to: number) => {
    while (from < to && /\s/.test(chars[from] ?? "")) from += 1;
    while (to > from && /\s/.test(chars[to - 1] ?? "")) to -= 1;
    if (to > from) ranges.push([from, to]);
  };
  while (index < chars.length) {
    if ([".", "!", "?"].includes(chars[index] ?? "")) {
      let end = index + 1;
      while (end < chars.length && ['"', "”", "’", "'"].includes(chars[end] ?? "")) end += 1;
      if (end === chars.length || /\s/.test(chars[end] ?? "")) {
        push(start, end);
        start = end;
        index = end;
        continue;
      }
    }
    index += 1;
  }
  push(start, chars.length);
  return ranges;
}

function slice(text: string, start: number, end: number): string {
  return [...text].slice(start, end).join("");
}

function excerpt(text: string, start: number, end: number): { text: string; start: number } {
  const chars = [...text];
  const from = Math.max(0, start - 120);
  const to = Math.min(chars.length, end + 120);
  let value = chars.slice(from, to).join("");
  let offset = start - from;
  if (from > 0) {
    value = `…${value}`;
    offset += 1;
  }
  if (to < chars.length) value = `${value}…`;
  if ([...value].length > MAX_EXCERPT) {
    value = [...value].slice(0, MAX_EXCERPT).join("");
  }
  return { text: value, start: offset };
}

function openingTitle(sentence: string): string | null {
  const trimmed = sentence.trim();
  if (['"', "“", "‘", "'"].includes(trimmed[0] ?? "")) return null;
  const title = trimmed.replace(/[.!?...”’"']+$/u, "").trim();
  if (title.split(/\s+/).length < 3 || [...title].length > 120) return null;
  return title;
}

function temporalCue(lower: string): string | null {
  const head = [...lower].slice(0, 48).join("");
  const prefixes = [
    "on ",
    "in ",
    "at ",
    "after ",
    "before ",
    "when ",
    "then ",
    "later ",
    "that night",
    "that morning",
    "the next",
  ];
  for (const prefix of prefixes) {
    if (head.startsWith(prefix)) return head.split(/\s+/).slice(0, 3).join(" ");
  }
  for (const month of MONTHS) if (head.includes(month)) return month;
  const year = head.match(/\b(1\d{3}|2\d{3})\b/);
  return year?.[1] ?? null;
}

function eventLanguage(sentence: string): { cue: string; verb: string } | null {
  const trimmed = sentence.trim();
  const length = [...trimmed].length;
  if (length < MIN_EVENT || length > MAX_EVENT || trimmed.endsWith("?")) return null;
  const dialogue = trimmed.replace(/[.!?]+$/u, "");
  if (
    ['"', "“", "‘"].includes(dialogue[0] ?? "") &&
    ['"', "”", "’"].includes(dialogue.at(-1) ?? "")
  ) {
    return null;
  }
  const lower = trimmed.toLocaleLowerCase();
  const cue = temporalCue(lower);
  if (!cue) return null;
  const words = lower
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ""));
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? "";
    if (!EVENT_VERBS.includes(word)) continue;
    const previous = words[index - 1] ?? "";
    if (previous === "not" || previous === "never" || previous.endsWith("n't")) continue;
    return { cue, verb: word };
  }
  return null;
}

function proposal(
  document: DocumentSummary,
  revision: RevisionSummary,
  kind: SceneEventProposalKind,
): SceneEventProposal {
  return {
    id: newId(),
    kind,
    documentId: document.id,
    documentTitle: document.title,
    revisionId: revision.id,
    revisionNumber: revision.revisionNumber,
    startBlock: 0,
    endBlock: 0,
    blockId: "block-0",
    charStart: null,
    charEnd: null,
    title: "",
    summary: "",
    titleBasis: "chapterTitle",
    explanation: "",
    excerpt: "",
    excerptStart: 0,
    status: "unreviewed",
    confirmedSceneId: null,
    confirmedEventId: null,
    reviewNote: "",
    reviewedAt: null,
    createdAt: now(),
    updatedAt: now(),
  };
}

export function scanMockProposals(project: ExtractionProject): ScanSceneEventProposalsResult {
  const started = Date.now();
  const currentDocuments = project.documents.filter((document) => {
    const revision = project.revisions[document.id]?.[0];
    return revision !== undefined;
  });
  const currentRevisions = new Set(
    currentDocuments.map((document) => project.revisions[document.id]?.[0]?.id).filter(Boolean),
  );
  const beforeScenes = new Set(project.sceneProposals.map((entry) => entry.id));
  const beforeEvents = new Set(project.eventProposals.map((entry) => entry.id));
  project.sceneProposals = project.sceneProposals.filter(
    (entry) => entry.status !== "unreviewed" || currentRevisions.has(entry.revisionId),
  );
  project.eventProposals = project.eventProposals.filter(
    (entry) => entry.status !== "unreviewed" || currentRevisions.has(entry.revisionId),
  );

  let sceneCreated = 0;
  let sceneUpdated = 0;
  let eventCreated = 0;
  let eventUpdated = 0;
  let blocksScanned = 0;

  for (const document of currentDocuments) {
    const revision = project.revisions[document.id]?.[0];
    if (!revision) continue;
    const content = project.revisionContent[revision.id] ?? '{"type":"doc","content":[]}';
    const docBlocks = blocks(content);
    blocksScanned += docBlocks.length;
    const sceneDrafts = sceneDraftsFor(docBlocks, document.title);
    const eventDrafts = eventDraftsFor(docBlocks);

    for (const draft of sceneDrafts) {
      const existing = project.sceneProposals.find(
        (entry) =>
          entry.revisionId === revision.id &&
          entry.startBlock === draft.startBlock &&
          entry.endBlock === draft.endBlock,
      );
      if (existing) {
        if (existing.status !== "unreviewed") continue;
        Object.assign(existing, draft, { updatedAt: now() });
        sceneUpdated += 1;
      } else {
        project.sceneProposals.push({
          ...proposal(document, revision, "scene"),
          ...draft,
        });
        sceneCreated += 1;
      }
    }
    for (const draft of eventDrafts) {
      const existing = project.eventProposals.find(
        (entry) =>
          entry.revisionId === revision.id &&
          entry.blockId === draft.blockId &&
          entry.charStart === draft.charStart &&
          entry.charEnd === draft.charEnd,
      );
      if (existing) {
        if (existing.status !== "unreviewed") continue;
        Object.assign(existing, draft, { updatedAt: now() });
        eventUpdated += 1;
      } else {
        project.eventProposals.push({
          ...proposal(document, revision, "event"),
          ...draft,
        });
        eventCreated += 1;
      }
    }
  }

  const removed =
    [...beforeScenes].filter((id) => !project.sceneProposals.some((entry) => entry.id === id))
      .length +
    [...beforeEvents].filter((id) => !project.eventProposals.some((entry) => entry.id === id))
      .length;
  return {
    documentsScanned: currentDocuments.length,
    blocksScanned,
    sceneProposalsCreated: sceneCreated,
    sceneProposalsUpdated: sceneUpdated,
    eventProposalsCreated: eventCreated,
    eventProposalsUpdated: eventUpdated,
    proposalsRemoved: removed,
    skippedArchivedDocuments: project.archived.length,
    scanTimeMs: Date.now() - started,
  };
}

function sceneDraftsFor(
  docBlocks: Array<{ type: string; text: string }>,
  chapterTitle: string,
): Array<Partial<SceneEventProposal>> {
  if (docBlocks.length === 0) return [];
  const starts: Array<{ start: number; marker: string; block: number | null }> = [
    { start: 0, marker: "chapter", block: null },
  ];
  docBlocks.forEach((block, index) => {
    if (block.type === "heading") starts.push({ start: index, marker: "heading", block: index });
    else if (block.type === "horizontalRule" || block.type === "horizontal_rule") {
      starts.push({ start: index + 1, marker: "horizontal_rule", block: index });
    } else if (isDivider(block)) {
      starts.push({ start: index + 1, marker: "divider", block: index });
    }
  });
  const unique = starts
    .sort((left, right) => left.start - right.start)
    .filter((entry, index, all) => index === 0 || entry.start !== all[index - 1]?.start)
    .filter((entry) => entry.start < docBlocks.length);
  return unique.flatMap((entry, position) => {
    let end = (unique[position + 1]?.start ?? docBlocks.length) - 1;
    while (end >= entry.start) {
      const block = docBlocks[end];
      if (
        block &&
        !["heading", "horizontalRule", "horizontal_rule"].includes(block.type) &&
        !isDivider(block) &&
        block.text.trim()
      )
        break;
      end -= 1;
    }
    if (end < entry.start) return [];
    const section = docBlocks.slice(entry.start, end + 1);
    const firstProse = section.find(
      (block) =>
        !["heading", "horizontalRule", "horizontal_rule"].includes(block.type) &&
        !isDivider(block) &&
        block.text.trim(),
    );
    if (!firstProse) return [];
    const heading = section.find((block) => block.type === "heading" && block.text.trim());
    const sentences = sentenceRanges(firstProse.text)
      .map(([start, finish]) => slice(firstProse.text, start, finish))
      .map(openingTitle)
      .find(Boolean);
    const title = heading?.text.trim() || sentences || chapterTitle;
    const titleBasis: ProposalTitleBasis = heading
      ? "heading"
      : sentences
        ? "openingSentence"
        : "chapterTitle";
    const marker =
      entry.marker === "heading"
        ? `Section starts at the heading in block ${entry.block}.`
        : entry.marker === "horizontal_rule"
          ? `Section follows the scene break in block ${entry.block}.`
          : entry.marker === "divider"
            ? `Section follows the divider in block ${entry.block}.`
            : "Whole chapter; no section marker was found.";
    const excerptText = [...firstProse.text].slice(0, MAX_EXCERPT).join("");
    return [
      {
        startBlock: entry.start,
        endBlock: end,
        blockId: `block-${entry.start}`,
        excerpt: excerptText,
        title,
        titleBasis,
        explanation: `${marker} Title from the ${titleBasis.replace(/([A-Z])/g, " $1").toLowerCase()}. First prose is in block ${docBlocks.indexOf(firstProse)}.`,
      },
    ];
  });
}

function eventDraftsFor(
  docBlocks: Array<{ type: string; text: string }>,
): Array<Partial<SceneEventProposal>> {
  return docBlocks.flatMap((block, blockIndex) => {
    if (["heading", "horizontalRule", "horizontal_rule"].includes(block.type) || isDivider(block))
      return [];
    return sentenceRanges(block.text).flatMap(([start, end]) => {
      const sentence = slice(block.text, start, end);
      const language = eventLanguage(sentence);
      if (!language) return [];
      const title = sentence
        .trim()
        .replace(/[.!?...”’"']+$/u, "")
        .trim()
        .slice(0, 120);
      if (!title) return [];
      const excerptData = excerpt(block.text, start, end);
      return [
        {
          startBlock: blockIndex,
          endBlock: blockIndex,
          blockId: `block-${blockIndex}`,
          charStart: start,
          charEnd: end,
          title,
          summary: sentence,
          titleBasis: "sentence" as ProposalTitleBasis,
          explanation: `Temporal cue “${language.cue}” and explicit change verb “${language.verb}” in block ${blockIndex}.`,
          excerpt: excerptData.text,
          excerptStart: excerptData.start,
        },
      ];
    });
  });
}

export function listMockProposals(
  project: ExtractionProject,
  input: ListSceneEventProposalsInput,
): SceneEventProposalList {
  const current = new Set(
    project.documents.map((document) => project.revisions[document.id]?.[0]?.id).filter(Boolean),
  );
  const counts: SceneEventProposalCounts = { unreviewed: 0, confirmed: 0, rejected: 0 };
  const all = [...project.sceneProposals, ...project.eventProposals].filter(
    (entry) =>
      current.has(entry.revisionId) &&
      (!input.kind || entry.kind === input.kind) &&
      (!input.documentId || entry.documentId === input.documentId),
  );
  for (const entry of all) counts[entry.status] += 1;
  const filtered = all
    .filter((entry) => !input.status || entry.status === input.status)
    .sort(
      (left, right) =>
        left.documentTitle.localeCompare(right.documentTitle) ||
        left.startBlock - right.startBlock ||
        left.kind.localeCompare(right.kind) ||
        left.id.localeCompare(right.id),
    );
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  const offset = Math.max(0, input.offset ?? 0);
  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
    counts,
  };
}

export function resolveMockProposal(
  project: ExtractionProject,
  kind: SceneEventProposalKind,
  input: {
    proposalId: string;
    action: "confirm" | "reject";
    title?: string | null;
    summary?: string | null;
    frameId?: string | null;
    note?: string | null;
  },
): SceneEventProposal {
  const collection = kind === "scene" ? project.sceneProposals : project.eventProposals;
  const entry = collection.find((candidate) => candidate.id === input.proposalId);
  if (!entry) {
    throw new IpcError("validation_error", `That ${kind} proposal no longer exists.`);
  }
  if (entry.status !== "unreviewed") {
    throw new IpcError("validation_error", "This proposal has already been reviewed.");
  }
  const note = input.note?.trim() ?? "";
  if ([...note].length > 1_000) {
    throw new IpcError("validation_error", "Review notes must be 1000 characters or fewer.");
  }
  if (input.action === "reject") {
    entry.status = "rejected";
    entry.reviewNote = note;
    entry.reviewedAt = now();
    entry.updatedAt = now();
    return entry;
  }
  const revision = (project.revisions[entry.documentId] ?? []).find(
    (candidate) => candidate.id === entry.revisionId,
  );
  if (!revision || project.revisions[entry.documentId]?.[0]?.id !== entry.revisionId) {
    throw new IpcError(
      "validation_error",
      "The source changed. Scan again before confirming this proposal.",
    );
  }
  const title = (input.title ?? entry.title).trim();
  if (!title) throw new IpcError("validation_error", "Give this record a title.");
  const summary = input.summary?.trim() ?? entry.summary;
  const frameId =
    input.frameId ??
    project.narrativeFrames.find((frame) => frame.isDefault && !frame.archivedAt)?.id;
  if (!frameId) throw new IpcError("validation_error", "Choose an active frame in this project.");
  const timestamp = now();
  if (kind === "scene") {
    const scene: ExtractionScene = {
      id: newId(),
      documentId: entry.documentId,
      revisionId: entry.revisionId,
      startBlock: entry.startBlock,
      endBlock: entry.endBlock,
      title,
      summary,
      frameId,
      timelineId: null,
      locationEntityId: null,
      storyOrder: null,
      revealOrder: null,
      manuscriptOrder: null,
      reviewStatus: "unreviewed",
      reviewNote: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      reviewedAt: null,
      archivedAt: null,
      participantEntityIds: [],
    };
    project.scenes.push(scene);
    entry.confirmedSceneId = scene.id;
  } else {
    const block = blocks(project.revisionContent[entry.revisionId] ?? "");
    const text = block[entry.startBlock]?.text ?? "";
    const sentence = slice(text, entry.charStart ?? 0, entry.charEnd ?? 0);
    const evidence: ExtractionEvidence = {
      id: newId(),
      documentId: entry.documentId,
      revisionId: entry.revisionId,
      blockIndex: entry.startBlock,
      charStart: entry.charStart,
      charEnd: entry.charEnd,
      excerpt: sentence,
      excerptHash: `mock-${entry.id}`,
      createdAt: timestamp,
    };
    const event: ExtractionEvent = {
      id: newId(),
      title,
      summary,
      frameId,
      timelineId: null,
      locationEntityId: null,
      timeLabel: null,
      validFrom: null,
      validTo: null,
      storyOrder: null,
      revealOrder: null,
      manuscriptOrder: null,
      reviewStatus: "unreviewed",
      reviewNote: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      reviewedAt: null,
      archivedAt: null,
      participantEntityIds: [],
      sceneIds: [],
      evidence: [evidence],
    };
    project.events.push(event);
    entry.confirmedEventId = event.id;
  }
  entry.title = title;
  entry.summary = summary;
  entry.status = "confirmed";
  entry.reviewNote = note;
  entry.reviewedAt = timestamp;
  entry.updatedAt = timestamp;
  return entry;
}
