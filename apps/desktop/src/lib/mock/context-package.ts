import type {
  BookSummary,
  CharacterKnowledge,
  CharacterProfile,
  CharacterState,
  ContextBudgetStatus,
  ContextPackage,
  ContextPackageEntry,
  ContextPackageExclusion,
  ContextPackageInput,
  ContextPackageSection,
  ContextPackageSource,
  ContextScopeDocument,
  ContextSectionKind,
  ContinuityFinding,
  DocumentSummary,
  EditorialBrief,
  EditorialSignal,
  EntityDetail,
  EntityFact,
  EntityRelationship,
  MeaningRecord,
  NarrativeEvent,
  NarrativeFrame,
  NarrativeTimeline,
  ProjectStyleProfile,
  ReaderReveal,
  RevisionSummary,
  Scene,
} from "@writer-copilot/contracts";
import { nodeText, parseEditorDocument } from "@/lib/editor-content";
import { IpcError } from "@/lib/errors";

const TOKEN_CHARACTERS = 4;
const WARNING_TOKENS = 2_000;
const MAX_TOKENS = 12_000;

export interface MockContextPackageProject {
  projectId: string;
  documents: DocumentSummary[];
  archivedDocuments: Array<{ id: string }>;
  books: BookSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  draftDocumentIds: string[];
  styleProfile: ProjectStyleProfile | null;
  brief: EditorialBrief;
  frames: NarrativeFrame[];
  timelines: NarrativeTimeline[];
  defaultFrameId: string;
  entityDetails: EntityDetail[];
  relationships: EntityRelationship[];
  scenes: Scene[];
  events: NarrativeEvent[];
  characterProfiles: CharacterProfile[];
  characterStates: CharacterState[];
  characterKnowledge: CharacterKnowledge[];
  readerReveals: ReaderReveal[];
  meaningRecords: MeaningRecord[];
  continuityOpen: ContinuityFinding[];
  continuityResolvedCount: number;
  signals: EditorialSignal[];
}

function validation(message: string): never {
  throw new IpcError("validation_error", message);
}

function charCount(value: string): number {
  return [...value].length;
}

function tokensForChars(chars: number): number {
  return Math.ceil(chars / TOKEN_CHARACTERS);
}

function line(lines: string[], label: string, value: string | null | undefined): void {
  const text = value?.trim() ?? "";
  if (text) lines.push(`${label}: ${text}`);
}

function optionalLine(lines: string[], label: string, value: string | null | undefined): void {
  if (value !== null && value !== undefined) line(lines, label, value);
}

function validityText(
  from: string | null | undefined,
  to: string | null | undefined,
): string | null {
  const start = from?.trim() ?? "";
  const end = to?.trim() ?? "";
  if (start && end) return `${start} to ${end}`;
  if (start) return `from ${start}`;
  if (end) return `until ${end}`;
  return null;
}

function styleProfileContent(profile: ProjectStyleProfile): string {
  const lines: string[] = [];
  line(lines, "Audience", profile.audience);
  if (profile.genres.length > 0) lines.push(`Genres: ${profile.genres.join(", ")}`);
  lines.push(`Point of view: ${profile.pointOfView}`);
  lines.push(`Tense: ${profile.tense}`);
  lines.push(`Narrative distance: ${profile.narrativeDistance}`);
  line(lines, "Voice notes", profile.voiceNotes);
  line(lines, "Style preferences", profile.stylePreferences);
  line(lines, "Avoid list", profile.avoidList);
  line(lines, "Content boundaries", profile.contentBoundaries);
  return lines.length > 0 ? lines.join("\n") : "No style details are saved.";
}

function briefContent(brief: EditorialBrief): string {
  return [
    `Chapters: ${brief.chapterCount}`,
    `Words: ${brief.totalWordCount}`,
    `Reading time (minutes): ${brief.totalReadingMinutes}`,
    `Scenes: ${brief.totalSceneCount}`,
    `Events: ${brief.totalEventCount}`,
    `Open signals: ${brief.openSignalCount}`,
    `Open review items: ${brief.openReviewCount}`,
    `Open continuity findings: ${brief.openContinuityCount}`,
    `Unreviewed canon records: ${brief.unreviewedCanonCount}`,
    `Deferred canon records: ${brief.deferredCanonCount}`,
    `Stale evidence links: ${brief.staleEvidenceCount}`,
    `Knowledge conflicts: ${brief.knowledgeConflictCount}`,
  ].join("\n");
}

function entityContent(detail: EntityDetail): string {
  const lines = [`${detail.entity.kind}: ${detail.entity.name}`];
  const description = detail.entity.description.trim();
  if (description) lines.push(description);
  const aliases = detail.aliases
    .filter((alias) => !alias.isPrimary)
    .map((alias) => alias.name)
    .join(", ");
  if (aliases) lines.push(`Also known as: ${aliases}`);
  return lines.join("\n");
}

function factContent(subjectName: string, fact: EntityFact): string {
  const object = fact.objectEntityName ?? fact.objectValue ?? "—";
  const lines = [
    `Subject: ${subjectName}`,
    `Predicate: ${fact.predicate}`,
    `Object: ${object}`,
    `Frame: ${fact.frame}`,
  ];
  optionalLine(lines, "Timeline", fact.timeline);
  const valid = validityText(fact.validFrom, fact.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  lines.push(`Review: ${fact.reviewStatus}`);
  return lines.join("\n");
}

function relationshipContent(relationship: EntityRelationship): string {
  const lines = [
    `Source: ${relationship.source.name}`,
    `Relationship: ${relationship.label}`,
    `Target: ${relationship.target.name}`,
    `Direction: ${relationship.direction}`,
    `Frame: ${relationship.frame}`,
  ];
  optionalLine(lines, "Timeline", relationship.timeline);
  const valid = validityText(relationship.validFrom, relationship.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  lines.push(`Review: ${relationship.reviewStatus}`);
  return lines.join("\n");
}

function sceneContent(
  scene: Scene,
  frameLabels: Map<string, string>,
  timelineLabels: Map<string, string>,
): string {
  const lines: string[] = [];
  line(lines, "Summary", scene.summary);
  if (scene.location) lines.push(`Location: ${scene.location.name}`);
  if (scene.participants.length > 0) {
    lines.push(`Participants: ${scene.participants.map((item) => item.name).join(", ")}`);
  }
  if (scene.events.length > 0) {
    lines.push(`Events: ${scene.events.map((item) => item.title).join(", ")}`);
  }
  lines.push(`Frame: ${frameLabels.get(scene.frameId) ?? scene.frameId}`);
  if (scene.timelineId) {
    lines.push(`Timeline: ${timelineLabels.get(scene.timelineId) ?? scene.timelineId}`);
  }
  if (scene.order.revealOrder !== null) lines.push(`Reveal order: ${scene.order.revealOrder}`);
  lines.push(`Review: ${scene.reviewStatus}`);
  return lines.join("\n");
}

function eventContent(
  event: NarrativeEvent,
  frameLabels: Map<string, string>,
  timelineLabels: Map<string, string>,
): string {
  const lines: string[] = [];
  line(lines, "Summary", event.summary);
  optionalLine(lines, "Time", event.timeLabel);
  const valid = validityText(event.validFrom, event.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  if (event.location) lines.push(`Location: ${event.location.name}`);
  if (event.participants.length > 0) {
    lines.push(`Participants: ${event.participants.map((item) => item.name).join(", ")}`);
  }
  if (event.scenes.length > 0) {
    lines.push(`Scenes: ${event.scenes.map((item) => item.title).join(", ")}`);
  }
  lines.push(`Frame: ${frameLabels.get(event.frameId) ?? event.frameId}`);
  if (event.timelineId) {
    lines.push(`Timeline: ${timelineLabels.get(event.timelineId) ?? event.timelineId}`);
  }
  if (event.order.revealOrder !== null) lines.push(`Reveal order: ${event.order.revealOrder}`);
  lines.push(`Review: ${event.reviewStatus}`);
  return lines.join("\n");
}

function characterProfileContent(profile: CharacterProfile): string {
  const lines: string[] = [];
  line(lines, "Summary", profile.summary);
  line(lines, "Temperament", profile.temperament);
  line(lines, "Values", profile.valuesNotes);
  line(lines, "Motivations", profile.motivations);
  line(lines, "Fears", profile.fears);
  line(lines, "Strengths", profile.strengths);
  line(lines, "Weaknesses", profile.weaknesses);
  line(lines, "Behavior patterns", profile.behaviorPatterns);
  line(lines, "Speech profile", profile.speechProfile);
  line(lines, "Physical expression", profile.physicalExpression);
  line(lines, "Social behavior", profile.socialBehavior);
  return lines.length > 0 ? lines.join("\n") : "No profile details are saved.";
}

function characterStateContent(characterName: string, state: CharacterState): string {
  const lines = [`Character: ${characterName}`, `Kind: ${state.kind}`, `Label: ${state.label}`];
  line(lines, "Details", state.details);
  lines.push(`Frame: ${state.frameLabel}`);
  optionalLine(lines, "Timeline", state.timelineLabel);
  optionalLine(lines, "Event", state.eventTitle);
  optionalLine(lines, "Time", state.timeLabel);
  const valid = validityText(state.validFrom, state.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  return lines.join("\n");
}

function knowledgeContent(knowledge: CharacterKnowledge): string {
  const lines = [
    `Character: ${knowledge.characterName}`,
    `Claim: ${knowledge.claim}`,
    `Stance: ${knowledge.stance}`,
    `Accuracy: ${knowledge.accuracy}`,
    `Frame: ${knowledge.frameLabel}`,
  ];
  optionalLine(lines, "Timeline", knowledge.timelineLabel);
  optionalLine(lines, "Event", knowledge.eventTitle);
  optionalLine(lines, "Time", knowledge.timeLabel);
  const valid = validityText(knowledge.validFrom, knowledge.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  lines.push(`Review: ${knowledge.reviewStatus}`);
  return lines.join("\n");
}

function revealContent(reveal: ReaderReveal): string {
  return [
    `Claim: ${reveal.claim}`,
    `Excerpt: ${reveal.excerpt}`,
    `Document: ${reveal.documentTitle}`,
    `Revision: ${reveal.revisionNumber}`,
    `Block: ${reveal.blockIndex + 1}`,
  ].join("\n");
}

function continuityContent(finding: ContinuityFinding): string {
  const label = finding.status.charAt(0).toUpperCase() + finding.status.slice(1);
  return [`Status: ${label}`, `Explanation: ${finding.explanation}`].join("\n");
}

function meaningContent(record: MeaningRecord): string {
  const lines = [`Kind: ${record.kind}`, `Statement: ${record.statement}`];
  if (record.labels.length > 0) lines.push(`Labels: ${record.labels.join(", ")}`);
  lines.push(`Frame: ${record.frameLabel}`);
  optionalLine(lines, "Timeline", record.timelineLabel);
  const valid = validityText(record.validFrom, record.validTo);
  if (valid) lines.push(`Valid: ${valid}`);
  lines.push(`Certainty: ${record.certainty}`);
  lines.push(`Review: ${record.reviewStatus}`);
  return lines.join("\n");
}

function signalRuleLabel(rule: EditorialSignal["rule"]): string {
  switch (rule) {
    case "long_paragraph":
      return "Long paragraph";
    case "long_sentence":
      return "Long sentence";
    case "repeated_opening":
      return "Repeated opening";
    case "filler_phrase":
      return "Possible filler phrase";
    case "cliche_phrase":
      return "Possible cliché phrase";
    case "repeated_phrase":
      return "Repeated phrase";
    case "chapter_metrics":
      return "Chapter metrics";
  }
}

function signalContent(signal: EditorialSignal): string {
  return [
    `Rule: ${signalRuleLabel(signal.rule)}`,
    `Detail: ${signal.detail}`,
    `Excerpt: ${signal.excerpt}`,
  ].join("\n");
}

function makeEntry(
  id: string,
  kind: string,
  title: string,
  content: string,
  source: ContextPackageSource,
): ContextPackageEntry {
  const characters = charCount(content);
  return {
    id,
    kind,
    title,
    content,
    source,
    characterCount: characters,
    estimatedTokens: tokensForChars(characters),
  };
}

function makeSection(
  kind: ContextSectionKind,
  title: string,
  entries: ContextPackageEntry[],
): ContextPackageSection {
  return {
    kind,
    title,
    entries,
    characterCount: entries.reduce((total, entry) => total + entry.characterCount, 0),
    estimatedTokens: entries.reduce((total, entry) => total + entry.estimatedTokens, 0),
  };
}

class Exclusions {
  items: ContextPackageExclusion[] = [];

  push(category: string, label: string, count: number, reason: string): void {
    if (count <= 0) return;
    this.items.push({ category, label, count, reason });
  }

  pushAlways(category: string, label: string, count: number, reason: string): void {
    this.items.push({ category, label, count, reason });
  }
}

function mockDigest(values: string[]): string {
  let output = "";
  for (let seed = 0; seed < 8; seed += 1) {
    let hash = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
    for (const value of values) {
      for (let index = 0; index <= value.length; index += 1) {
        const code = index === value.length ? 0x1f : value.charCodeAt(index);
        hash ^= code;
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
    }
    output += hash.toString(16).padStart(8, "0");
  }
  return output;
}

export function buildMockContextPackage(
  project: MockContextPackageProject,
  input: ContextPackageInput,
): ContextPackage {
  const include = (flag: boolean | undefined) => Boolean(flag);
  const documentIds = (input.documentIds ?? []).map((value) => value.trim()).filter(Boolean);
  const selection = input.selection ?? null;
  if (selection && documentIds.length > 0) {
    validation("Choose chapters or a passage, not both.");
  }
  if (!selection && documentIds.length === 0) {
    validation("Choose at least one chapter or a passage.");
  }
  let selectedIds: string[];
  if (selection) {
    if (selection.startBlock > selection.endBlock) {
      validation("The passage start block must be before the end block.");
    }
    selectedIds = [selection.documentId.trim()];
  } else {
    selectedIds = [...new Set(documentIds)];
  }

  const documentById = new Map(project.documents.map((doc) => [doc.id, doc]));
  for (const id of selectedIds) {
    const doc = documentById.get(id);
    if (!doc) {
      if (project.archivedDocuments.some((entry) => entry.id === id)) {
        validation("That chapter is archived. Restore it before including it in a preview.");
      }
      validation("That chapter is not part of this project.");
    }
    const current = project.revisions[doc.id]?.[0];
    if (!current) {
      validation(
        `Chapter “${doc.title}” has no committed revision. Save a revision before previewing it.`,
      );
    }
  }

  const selectedSet = new Set(selectedIds);
  const bookPositions = new Map(project.books.map((book) => [book.id, book.position]));
  const orderedSelected = [...project.documents]
    .filter((doc) => selectedSet.has(doc.id))
    .sort((left, right) => {
      const bookDifference =
        (bookPositions.get(left.bookId) ?? 0) - (bookPositions.get(right.bookId) ?? 0);
      if (bookDifference !== 0) return bookDifference;
      const leftGroup = left.parentId
        ? (documentById.get(left.parentId)?.position ?? left.position)
        : left.position;
      const rightGroup = right.parentId
        ? (documentById.get(right.parentId)?.position ?? right.position)
        : right.position;
      if (leftGroup !== rightGroup) return leftGroup - rightGroup;
      const nestingDifference = (left.parentId ? 1 : 0) - (right.parentId ? 1 : 0);
      if (nestingDifference !== 0) return nestingDifference;
      if (left.position !== right.position) return left.position - right.position;
      const titleDifference = left.title.localeCompare(right.title);
      if (titleDifference !== 0) return titleDifference;
      return left.id.localeCompare(right.id);
    });

  const exclusions = new Exclusions();
  exclusions.push(
    "manuscript",
    "Chapters not selected",
    project.documents.length - orderedSelected.length,
    "Only the selected chapters are included.",
  );
  exclusions.push(
    "manuscript",
    "Archived chapters",
    project.archivedDocuments.length,
    "Archived chapters are never included.",
  );

  const manuscriptEntries: ContextPackageEntry[] = [];
  const scopeDocuments: ContextScopeDocument[] = [];
  let draftCount = 0;
  let blocksOutsideCount = 0;
  for (const doc of orderedSelected) {
    const current = project.revisions[doc.id]?.[0];
    if (!current) {
      validation(
        `Chapter “${doc.title}” has no committed revision. Save a revision before previewing it.`,
      );
    }
    const contentJson = project.revisionContent[current.id];
    if (contentJson === undefined) {
      validation(`Could not read the committed revision for “${doc.title}”.`);
    }
    const parsed = parseEditorDocument(contentJson);
    const topLevel = Array.isArray(parsed.content) ? parsed.content : [];
    const blocks = topLevel
      .map((node, index) => ({ index, text: nodeText(node).trim() }))
      .filter((block) => block.text.length > 0);
    let includedBlocks = blocks;
    let blockStart: number | null = null;
    let blockEnd: number | null = null;
    if (selection) {
      if (blocks.length === 0) validation("That passage has no committed text.");
      if (selection.startBlock >= topLevel.length || selection.endBlock >= topLevel.length) {
        validation("That block range is outside the committed chapter.");
      }
      includedBlocks = blocks.filter(
        (block) => block.index >= selection.startBlock && block.index <= selection.endBlock,
      );
      blocksOutsideCount += blocks.length - includedBlocks.length;
      if (includedBlocks.length === 0) validation("That passage has no committed text.");
      blockStart = selection.startBlock;
      blockEnd = selection.endBlock;
    } else if (blocks.length === 0) {
      validation(
        `Chapter “${doc.title}” has no committed text. Save a revision before previewing it.`,
      );
    }
    if (project.draftDocumentIds.includes(doc.id)) draftCount += 1;
    scopeDocuments.push({
      documentId: doc.id,
      title: doc.title,
      revisionId: current.id,
      revisionNumber: current.revisionNumber,
      blockStart,
      blockEnd,
    });
    for (const block of includedBlocks) {
      const chars = charCount(block.text);
      manuscriptEntries.push(
        makeEntry(
          `manuscript:${doc.id}:${current.id}:${block.index}`,
          "manuscript_block",
          `${doc.title} · Block ${block.index + 1}`,
          block.text,
          {
            documentId: doc.id,
            documentTitle: doc.title,
            revisionId: current.id,
            revisionNumber: current.revisionNumber,
            blockIndex: block.index,
            blockStart: null,
            blockEnd: null,
            charStart: 0,
            charEnd: chars,
            recordId: null,
            recordKind: null,
          },
        ),
      );
    }
  }
  exclusions.push(
    "manuscript",
    "Recovery drafts",
    draftCount,
    "Unsaved recovery drafts are never included.",
  );
  exclusions.push(
    "manuscript",
    "Blocks outside the passage",
    blocksOutsideCount,
    "Only the selected block range is included.",
  );

  const frame =
    input.frameId != null
      ? project.frames.find((entry) => entry.id === input.frameId)
      : project.frames.find((entry) => entry.id === project.defaultFrameId);
  if (input.frameId != null && !frame) {
    validation("Choose an active narrative frame from this project.");
  }
  if (!frame) validation("This project has no active default frame.");
  const timeline =
    input.timelineId != null
      ? project.timelines.find((entry) => entry.id === input.timelineId)
      : null;
  if (input.timelineId != null && !timeline) {
    validation("Choose an active narrative timeline from this project.");
  }
  const scope = {
    documents: scopeDocuments,
    frameId: frame.id,
    frameLabel: frame.label,
    timelineId: timeline?.id ?? null,
    timelineLabel: timeline?.label ?? null,
    revealLimit: input.revealLimit ?? null,
    revisionPolicy: "committed",
  };

  const frameLabels = new Map(project.frames.map((entry) => [entry.id, entry.label]));
  const timelineLabels = new Map(project.timelines.map((entry) => [entry.id, entry.label]));
  const entityNames = new Map(
    project.entityDetails.map((detail) => [detail.entity.id, detail.entity.name]),
  );

  const totalFactCount = project.entityDetails.reduce(
    (total, detail) => total + detail.facts.length,
    0,
  );
  const openCurrentSignalCount = project.signals.filter(
    (signal) => signal.status === "open" && !signal.isStale,
  ).length;

  const sections: ContextPackageSection[] = [];
  sections.push(makeSection("manuscript", "Manuscript passages", manuscriptEntries));

  if (include(input.includeStyleProfile)) {
    if (project.styleProfile) {
      sections.push(
        makeSection("style_profile", "Style profile", [
          makeEntry(
            "style-profile",
            "style_profile",
            "Style profile",
            styleProfileContent(project.styleProfile),
            {
              documentId: null,
              documentTitle: null,
              revisionId: null,
              revisionNumber: null,
              blockIndex: null,
              blockStart: null,
              blockEnd: null,
              charStart: null,
              charEnd: null,
              recordId: project.styleProfile.projectId,
              recordKind: "style_profile",
            },
          ),
        ]),
      );
    } else {
      exclusions.pushAlways("style_profile", "Style profile", 0, "No style profile is saved.");
      sections.push(makeSection("style_profile", "Style profile", []));
    }
  } else {
    exclusions.push(
      "style_profile",
      "Style profile",
      project.styleProfile ? 1 : 0,
      "Not included by scope.",
    );
  }

  if (include(input.includeBriefMetrics)) {
    sections.push(
      makeSection("brief_metrics", "Editorial brief", [
        makeEntry(
          "editorial-brief",
          "editorial_brief",
          "Editorial brief",
          briefContent(project.brief),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: "editorial-brief",
            recordKind: "editorial_brief",
          },
        ),
      ]),
    );
  } else {
    exclusions.push(
      "brief_metrics",
      "Editorial brief",
      project.brief.chapterCount > 0 ? 1 : 0,
      "Not included by scope.",
    );
  }

  if (include(input.includeEntities)) {
    sections.push(
      makeSection(
        "entities",
        "Entities",
        project.entityDetails.map((detail) =>
          makeEntry(
            `entity:${detail.entity.id}`,
            "entity",
            detail.entity.name,
            entityContent(detail),
            {
              documentId: null,
              documentTitle: null,
              revisionId: null,
              revisionNumber: null,
              blockIndex: null,
              blockStart: null,
              blockEnd: null,
              charStart: null,
              charEnd: null,
              recordId: detail.entity.id,
              recordKind: "entity",
            },
          ),
        ),
      ),
    );
  } else {
    exclusions.push("entities", "Entities", project.entityDetails.length, "Not included by scope.");
  }

  if (include(input.includeFacts)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    for (const detail of project.entityDetails) {
      for (const fact of detail.facts) {
        if (fact.reviewStatus === "rejected" || fact.reviewStatus === "superseded") {
          rejectedCount += 1;
          continue;
        }
        entries.push(
          makeEntry(
            `fact:${fact.id}`,
            "fact",
            `${detail.entity.name} · ${fact.predicate}`,
            factContent(detail.entity.name, fact),
            {
              documentId: null,
              documentTitle: null,
              revisionId: null,
              revisionNumber: null,
              blockIndex: null,
              blockStart: null,
              blockEnd: null,
              charStart: null,
              charEnd: null,
              recordId: fact.id,
              recordKind: "fact",
            },
          ),
        );
      }
    }
    exclusions.push(
      "facts",
      "Rejected or superseded facts",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    sections.push(makeSection("facts", "Facts", entries));
  } else {
    exclusions.push("facts", "Facts", totalFactCount, "Not included by scope.");
  }

  if (include(input.includeRelationships)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    for (const relationship of project.relationships) {
      if (relationship.reviewStatus === "rejected" || relationship.reviewStatus === "superseded") {
        rejectedCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `relationship:${relationship.id}`,
          "relationship",
          relationship.label,
          relationshipContent(relationship),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: relationship.id,
            recordKind: "relationship",
          },
        ),
      );
    }
    exclusions.push(
      "relationships",
      "Rejected or superseded relationships",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    sections.push(makeSection("relationships", "Relationships", entries));
  } else {
    exclusions.push(
      "relationships",
      "Relationships",
      project.relationships.length,
      "Not included by scope.",
    );
  }

  if (include(input.includeScenes)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    let frameCount = 0;
    let timelineCount = 0;
    let revealCount = 0;
    for (const scene of project.scenes) {
      if (scene.reviewStatus === "rejected" || scene.reviewStatus === "superseded") {
        rejectedCount += 1;
        continue;
      }
      if (scene.frameId !== frame.id) {
        frameCount += 1;
        continue;
      }
      if (timeline && scene.timelineId !== timeline.id) {
        timelineCount += 1;
        continue;
      }
      if (
        input.revealLimit != null &&
        (scene.order.revealOrder == null || scene.order.revealOrder > input.revealLimit)
      ) {
        revealCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `scene:${scene.id}`,
          "scene",
          scene.title,
          sceneContent(scene, frameLabels, timelineLabels),
          {
            documentId: scene.documentId,
            documentTitle: scene.documentTitle,
            revisionId: scene.revisionId,
            revisionNumber: scene.revisionNumber,
            blockIndex: null,
            blockStart: scene.startBlock,
            blockEnd: scene.endBlock,
            charStart: null,
            charEnd: null,
            recordId: scene.id,
            recordKind: "scene",
          },
        ),
      );
    }
    exclusions.push(
      "scenes",
      "Rejected or superseded scenes",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    exclusions.push(
      "scenes",
      "Scenes outside the frame",
      frameCount,
      "Outside the selected narrative frame.",
    );
    exclusions.push(
      "scenes",
      "Scenes outside the timeline",
      timelineCount,
      "Outside the selected timeline.",
    );
    exclusions.push(
      "scenes",
      "Scenes above the reveal limit",
      revealCount,
      "Above the reveal limit or with no reveal order.",
    );
    sections.push(makeSection("scenes", "Scenes", entries));
  } else {
    exclusions.push("scenes", "Scenes", project.scenes.length, "Not included by scope.");
  }

  if (include(input.includeEvents)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    let frameCount = 0;
    let timelineCount = 0;
    let revealCount = 0;
    for (const event of project.events) {
      if (event.reviewStatus === "rejected" || event.reviewStatus === "superseded") {
        rejectedCount += 1;
        continue;
      }
      if (event.frameId !== frame.id) {
        frameCount += 1;
        continue;
      }
      if (timeline && event.timelineId !== timeline.id) {
        timelineCount += 1;
        continue;
      }
      if (
        input.revealLimit != null &&
        (event.order.revealOrder == null || event.order.revealOrder > input.revealLimit)
      ) {
        revealCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `event:${event.id}`,
          "event",
          event.title,
          eventContent(event, frameLabels, timelineLabels),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: event.id,
            recordKind: "event",
          },
        ),
      );
    }
    exclusions.push(
      "events",
      "Rejected or superseded events",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    exclusions.push(
      "events",
      "Events outside the frame",
      frameCount,
      "Outside the selected narrative frame.",
    );
    exclusions.push(
      "events",
      "Events outside the timeline",
      timelineCount,
      "Outside the selected timeline.",
    );
    exclusions.push(
      "events",
      "Events above the reveal limit",
      revealCount,
      "Above the reveal limit or with no reveal order.",
    );
    sections.push(makeSection("events", "Events", entries));
  } else {
    exclusions.push("events", "Events", project.events.length, "Not included by scope.");
  }

  if (include(input.includeCharacterStates)) {
    const entries: ContextPackageEntry[] = [];
    for (const profile of project.characterProfiles) {
      entries.push(
        makeEntry(
          `character-profile:${profile.id}`,
          "character_profile",
          `${profile.entity.name} profile`,
          characterProfileContent(profile),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: profile.id,
            recordKind: "character_profile",
          },
        ),
      );
    }
    let frameCount = 0;
    let timelineCount = 0;
    for (const state of project.characterStates) {
      if (state.frameId !== frame.id) {
        frameCount += 1;
        continue;
      }
      if (timeline && state.timelineId !== timeline.id) {
        timelineCount += 1;
        continue;
      }
      const characterName = entityNames.get(state.characterEntityId) ?? "Character";
      entries.push(
        makeEntry(
          `character-state:${state.id}`,
          "character_state",
          `${characterName} · ${state.label}`,
          characterStateContent(characterName, state),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: state.id,
            recordKind: "character_state",
          },
        ),
      );
    }
    exclusions.push(
      "character_states",
      "Character states outside the frame",
      frameCount,
      "Outside the selected narrative frame.",
    );
    exclusions.push(
      "character_states",
      "Character states outside the timeline",
      timelineCount,
      "Outside the selected timeline.",
    );
    sections.push(makeSection("character_states", "Character profiles and states", entries));
  } else {
    exclusions.push(
      "character_states",
      "Character profiles and states",
      project.characterProfiles.length + project.characterStates.length,
      "Not included by scope.",
    );
  }

  if (include(input.includeKnowledgeBoundaries)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    let frameCount = 0;
    let timelineCount = 0;
    for (const knowledge of project.characterKnowledge) {
      if (knowledge.reviewStatus === "rejected" || knowledge.reviewStatus === "superseded") {
        rejectedCount += 1;
        continue;
      }
      if (knowledge.frameId !== frame.id) {
        frameCount += 1;
        continue;
      }
      if (timeline && knowledge.timelineId !== timeline.id) {
        timelineCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `character-knowledge:${knowledge.id}`,
          "character_knowledge",
          `${knowledge.characterName} · ${knowledge.claim}`,
          knowledgeContent(knowledge),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: knowledge.id,
            recordKind: "character_knowledge",
          },
        ),
      );
    }
    let outsideRevealCount = 0;
    for (const reveal of project.readerReveals) {
      const inDocument = selectedSet.has(reveal.documentId);
      const inRange =
        !selection ||
        (reveal.blockIndex >= selection.startBlock && reveal.blockIndex <= selection.endBlock);
      if (!inDocument || !inRange) {
        outsideRevealCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `reader-reveal:${reveal.id}`,
          "reader_reveal",
          `${reveal.documentTitle} · ${reveal.claim}`,
          revealContent(reveal),
          {
            documentId: reveal.documentId,
            documentTitle: reveal.documentTitle,
            revisionId: reveal.revisionId,
            revisionNumber: reveal.revisionNumber,
            blockIndex: reveal.blockIndex,
            blockStart: null,
            blockEnd: null,
            charStart: reveal.charStart,
            charEnd: reveal.charEnd,
            recordId: reveal.id,
            recordKind: "reader_reveal",
          },
        ),
      );
    }
    exclusions.push(
      "knowledge_boundaries",
      "Rejected or superseded knowledge",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    exclusions.push(
      "knowledge_boundaries",
      "Knowledge outside the frame",
      frameCount,
      "Outside the selected narrative frame.",
    );
    exclusions.push(
      "knowledge_boundaries",
      "Knowledge outside the timeline",
      timelineCount,
      "Outside the selected timeline.",
    );
    exclusions.push(
      "knowledge_boundaries",
      "Reader reveals outside the selected chapters",
      outsideRevealCount,
      "Reader reveals are included only for the selected chapters and passage.",
    );
    sections.push(makeSection("knowledge_boundaries", "Knowledge and reveals", entries));
  } else {
    exclusions.push(
      "knowledge_boundaries",
      "Knowledge and reveals",
      project.characterKnowledge.length + project.readerReveals.length,
      "Not included by scope.",
    );
  }

  if (include(input.includeContinuity)) {
    const entries: ContextPackageEntry[] = [];
    let staleCount = 0;
    for (const finding of project.continuityOpen) {
      if (finding.isStale) {
        staleCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `continuity:${finding.id}`,
          "continuity_finding",
          finding.title,
          continuityContent(finding),
          {
            documentId: null,
            documentTitle: null,
            revisionId: null,
            revisionNumber: null,
            blockIndex: null,
            blockStart: null,
            blockEnd: null,
            charStart: null,
            charEnd: null,
            recordId: finding.id,
            recordKind: "continuity_finding",
          },
        ),
      );
    }
    exclusions.push(
      "continuity",
      "Resolved continuity findings",
      project.continuityResolvedCount,
      "Only open continuity findings are included.",
    );
    exclusions.push(
      "continuity",
      "Stale continuity findings",
      staleCount,
      "Findings with stale sources are not included.",
    );
    sections.push(makeSection("continuity", "Continuity findings", entries));
  } else {
    exclusions.push(
      "continuity",
      "Continuity findings",
      project.continuityOpen.length,
      "Not included by scope.",
    );
  }

  if (include(input.includeMeaningRecords)) {
    const entries: ContextPackageEntry[] = [];
    let rejectedCount = 0;
    let frameCount = 0;
    let timelineCount = 0;
    for (const record of project.meaningRecords) {
      if (record.reviewStatus === "rejected" || record.reviewStatus === "superseded") {
        rejectedCount += 1;
        continue;
      }
      if (record.frameId !== frame.id) {
        frameCount += 1;
        continue;
      }
      if (timeline && record.timelineId !== timeline.id) {
        timelineCount += 1;
        continue;
      }
      entries.push(
        makeEntry(`meaning:${record.id}`, "meaning_record", record.title, meaningContent(record), {
          documentId: null,
          documentTitle: null,
          revisionId: null,
          revisionNumber: null,
          blockIndex: null,
          blockStart: null,
          blockEnd: null,
          charStart: null,
          charEnd: null,
          recordId: record.id,
          recordKind: "meaning_record",
        }),
      );
    }
    exclusions.push(
      "meaning_records",
      "Rejected or superseded meaning records",
      rejectedCount,
      "Rejected or superseded records are not included.",
    );
    exclusions.push(
      "meaning_records",
      "Meaning records outside the frame",
      frameCount,
      "Outside the selected narrative frame.",
    );
    exclusions.push(
      "meaning_records",
      "Meaning records outside the timeline",
      timelineCount,
      "Outside the selected timeline.",
    );
    sections.push(makeSection("meaning_records", "Meaning records", entries));
  } else {
    exclusions.push(
      "meaning_records",
      "Meaning records",
      project.meaningRecords.length,
      "Not included by scope.",
    );
  }

  if (include(input.includeSignals)) {
    const entries: ContextPackageEntry[] = [];
    let decidedCount = 0;
    let staleCount = 0;
    let outsideCount = 0;
    for (const signal of project.signals) {
      if (signal.status !== "open") {
        decidedCount += 1;
        continue;
      }
      if (signal.isStale) {
        staleCount += 1;
        continue;
      }
      const inDocument = selectedSet.has(signal.documentId);
      const inRange =
        !selection ||
        signal.blockId === "summary" ||
        (signal.blockIndex >= selection.startBlock && signal.blockIndex <= selection.endBlock);
      if (!inDocument || !inRange) {
        outsideCount += 1;
        continue;
      }
      entries.push(
        makeEntry(
          `editorial-signal:${signal.id}`,
          "editorial_signal",
          `${signal.documentTitle} · ${signalRuleLabel(signal.rule)}`,
          signalContent(signal),
          {
            documentId: signal.documentId,
            documentTitle: signal.documentTitle,
            revisionId: signal.revisionId,
            revisionNumber: signal.revisionNumber,
            blockIndex: signal.blockIndex,
            blockStart: null,
            blockEnd: null,
            charStart: signal.charStart,
            charEnd: signal.charEnd,
            recordId: signal.id,
            recordKind: "editorial_signal",
          },
        ),
      );
    }
    exclusions.push(
      "editorial_signals",
      "Decided signals",
      decidedCount,
      "Only open signals are included.",
    );
    exclusions.push(
      "editorial_signals",
      "Stale signals",
      staleCount,
      "Signals on older revisions are not included.",
    );
    exclusions.push(
      "editorial_signals",
      "Signals outside the selected chapters",
      outsideCount,
      "Signals are included only for the selected chapters and passage.",
    );
    sections.push(makeSection("editorial_signals", "Editorial signals", entries));
  } else {
    exclusions.push(
      "editorial_signals",
      "Editorial signals",
      openCurrentSignalCount,
      "Not included by scope.",
    );
  }

  const characterCount = sections.reduce((total, section) => total + section.characterCount, 0);
  const entryCount = sections.reduce((total, section) => total + section.entries.length, 0);
  const estimatedTokens = sections.reduce((total, section) => total + section.estimatedTokens, 0);
  if (estimatedTokens > MAX_TOKENS) {
    validation(
      `This scope is too large: about ${estimatedTokens} tokens. The preview limit is ${MAX_TOKENS} tokens. Select fewer chapters or a passage.`,
    );
  }
  const warnings: string[] = [];
  const budgetStatus: ContextBudgetStatus = estimatedTokens > WARNING_TOKENS ? "warning" : "ok";
  if (estimatedTokens > WARNING_TOKENS) {
    warnings.push(
      `This preview is large: about ${estimatedTokens} tokens. Check the target model's context limit before sending.`,
    );
  }
  const digest = mockDigest([
    project.projectId,
    scope.frameId,
    scope.frameLabel,
    scope.timelineId ?? "none",
    scope.timelineLabel ?? "none",
    scope.revealLimit == null ? "none" : String(scope.revealLimit),
    scope.revisionPolicy,
    ...scope.documents.flatMap((doc) => [
      doc.documentId,
      doc.title,
      doc.revisionId,
      String(doc.revisionNumber),
      doc.blockStart == null ? "none" : String(doc.blockStart),
      doc.blockEnd == null ? "none" : String(doc.blockEnd),
    ]),
    ...sections.flatMap((section) => [
      section.kind,
      section.title,
      ...section.entries.flatMap((entry) => [entry.id, entry.kind, entry.title, entry.content]),
    ]),
    ...exclusions.items.flatMap((item) => [
      item.category,
      item.label,
      String(item.count),
      item.reason,
    ]),
    ...warnings,
  ]);

  return {
    projectId: project.projectId,
    digest,
    scope,
    sections,
    exclusions: exclusions.items,
    warnings,
    entryCount,
    characterCount,
    estimatedTokens,
    tokenCharacterRatio: TOKEN_CHARACTERS,
    warningThresholdTokens: WARNING_TOKENS,
    maxTokens: MAX_TOKENS,
    budgetStatus,
  } satisfies ContextPackage;
}
