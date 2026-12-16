import type {
  BookSummary,
  CanonReviewCounts,
  DocumentSummary,
  EditorialBrief,
  EditorialChapterBrief,
  RevisionSummary,
} from "@writer-copilot/contracts";
import { nodeText, parseEditorDocument } from "@/lib/editor-content";

const READING_WORDS_PER_MINUTE = 200;

interface MockBriefScene {
  id: string;
  documentId: string;
  archivedAt: string | null;
}

interface MockBriefEvent {
  id: string;
  archivedAt: string | null;
  sceneIds: string[];
  evidence: Array<{ documentId: string }>;
}

interface MockBriefReviewRow {
  documentId: string;
  revisionId: string;
  status: string;
}

interface MockBriefSignalRow {
  documentId: string;
  revisionId: string;
  status: string;
}

export interface MockEditorialBriefProject {
  documents: DocumentSummary[];
  books: BookSummary[];
  revisions: Record<string, RevisionSummary[]>;
  revisionContent: Record<string, string>;
  scenes: MockBriefScene[];
  events: MockBriefEvent[];
  editorialSignals: MockBriefSignalRow[];
  mentions: MockBriefReviewRow[];
  sceneProposals: MockBriefReviewRow[];
  eventProposals: MockBriefReviewRow[];
  dialogueAttributions: MockBriefReviewRow[];
  continuityFindings: Array<{ status: string }>;
}

function committedBlockTexts(contentJson: string): string[] {
  const document = parseEditorDocument(contentJson);
  const content = document.content;
  if (!Array.isArray(content)) return [];
  return content.map((node) => nodeText(node).trim()).filter((text) => text.length > 0);
}

function sentenceCount(text: string): number {
  const chars = [...text];
  let count = 0;
  let start = 0;
  const hasText = (from: number, to: number) =>
    chars.slice(from, to).some((character) => character.trim() !== "");
  for (let index = 0; index < chars.length; index += 1) {
    const character = chars[index];
    if (character === "." || character === "!" || character === "?") {
      let end = index + 1;
      while (end < chars.length && ['"', "”", "’", "'"].includes(chars[end]!)) {
        end += 1;
      }
      if (hasText(start, end)) count += 1;
      start = end;
    }
  }
  if (start < chars.length && hasText(start, chars.length)) count += 1;
  if (count === 0 && chars.some((character) => character.trim() !== "")) count = 1;
  return count;
}

function countByDocument(
  rows: MockBriefReviewRow[],
  currentRevision: (documentId: string) => string | null,
) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.status === "confirmed" || row.status === "rejected") continue;
    if (currentRevision(row.documentId) !== row.revisionId) continue;
    counts.set(row.documentId, (counts.get(row.documentId) ?? 0) + 1);
  }
  return counts;
}

export function buildMockEditorialBrief(
  project: MockEditorialBriefProject,
  canonCounts: CanonReviewCounts,
): EditorialBrief {
  const currentRevision = (documentId: string) => project.revisions[documentId]?.[0]?.id ?? null;
  const activeScenes = project.scenes.filter((scene) => !scene.archivedAt);
  const activeEvents = project.events.filter((event) => !event.archivedAt);

  const sceneCounts = new Map<string, number>();
  for (const scene of activeScenes) {
    sceneCounts.set(scene.documentId, (sceneCounts.get(scene.documentId) ?? 0) + 1);
  }

  const sceneById = new Map(activeScenes.map((scene) => [scene.id, scene]));
  const eventCounts = new Map<string, number>();
  for (const event of activeEvents) {
    const documents = new Set<string>();
    for (const evidence of event.evidence ?? []) {
      if (evidence.documentId) documents.add(evidence.documentId);
    }
    for (const sceneId of event.sceneIds ?? []) {
      const scene = sceneById.get(sceneId);
      if (scene) documents.add(scene.documentId);
    }
    for (const documentId of documents) {
      eventCounts.set(documentId, (eventCounts.get(documentId) ?? 0) + 1);
    }
  }

  const signalCounts = new Map<string, number>();
  for (const signal of project.editorialSignals) {
    if (signal.status !== "open") continue;
    if (currentRevision(signal.documentId) !== signal.revisionId) continue;
    signalCounts.set(signal.documentId, (signalCounts.get(signal.documentId) ?? 0) + 1);
  }

  const reviewCounts = new Map<string, number>();
  for (const [documentId, count] of [
    ...countByDocument(project.mentions, currentRevision),
    ...countByDocument(project.sceneProposals, currentRevision),
    ...countByDocument(project.eventProposals, currentRevision),
    ...countByDocument(project.dialogueAttributions, currentRevision),
  ]) {
    reviewCounts.set(documentId, (reviewCounts.get(documentId) ?? 0) + count);
  }

  const openContinuityCount = project.continuityFindings.filter(
    (finding) => finding.status === "possible" || finding.status === "likely",
  ).length;

  const bookTitles = new Map(project.books.map((book) => [book.id, book.title]));
  const bookPositions = new Map(project.books.map((book) => [book.id, book.position]));
  const documentById = new Map(project.documents.map((document) => [document.id, document]));
  const orderedDocuments = [...project.documents].sort((left, right) => {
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

  const chapters: EditorialChapterBrief[] = [];
  let totalWordCount = 0;
  let openSignalCount = 0;
  let openReviewCount = 0;
  let emptyChapterCount = 0;
  let unscenedChapterCount = 0;

  for (const document of orderedDocuments) {
    const current = project.revisions[document.id]?.[0];
    const content = current ? project.revisionContent[current.id] : undefined;
    let wordCount = 0;
    let paragraphCount = 0;
    let sentenceTotal = 0;
    let textChars = 0;
    let dialogueChars = 0;
    if (content !== undefined) {
      const blocks = committedBlockTexts(content);
      paragraphCount = blocks.length;
      for (const text of blocks) {
        wordCount += text.split(/\s+/).filter(Boolean).length;
        const chars = [...text];
        textChars += chars.length;
        if (chars.some((character) => ['"', "“", "”"].includes(character))) {
          dialogueChars += chars.length;
        }
        sentenceTotal += sentenceCount(text);
      }
    }
    const averageSentenceLength =
      sentenceTotal > 0 ? Math.round((wordCount / sentenceTotal) * 10) / 10 : 0;
    const dialogueSharePercent = textChars > 0 ? Math.round((dialogueChars * 100) / textChars) : 0;
    const estimatedReadingMinutes =
      wordCount === 0 ? 0 : Math.ceil(wordCount / READING_WORDS_PER_MINUTE);
    const sceneCount = sceneCounts.get(document.id) ?? 0;
    const chapterSignalCount = signalCounts.get(document.id) ?? 0;
    const chapterReviewCount = reviewCounts.get(document.id) ?? 0;

    if (wordCount === 0) emptyChapterCount += 1;
    else if (sceneCount === 0) unscenedChapterCount += 1;
    totalWordCount += wordCount;
    openSignalCount += chapterSignalCount;
    openReviewCount += chapterReviewCount;

    chapters.push({
      documentId: document.id,
      title: document.title,
      bookTitle: bookTitles.get(document.bookId) ?? "Manuscript",
      wordCount,
      paragraphCount,
      sentenceCount: sentenceTotal,
      averageSentenceLength,
      dialogueSharePercent,
      estimatedReadingMinutes,
      sceneCount,
      eventCount: eventCounts.get(document.id) ?? 0,
      openSignalCount: chapterSignalCount,
      openReviewCount: chapterReviewCount,
      latestRevisionNumber: current?.revisionNumber ?? 0,
      updatedAt: document.updatedAt,
    });
  }

  return {
    chapterCount: chapters.length,
    totalWordCount,
    totalReadingMinutes:
      totalWordCount === 0 ? 0 : Math.ceil(totalWordCount / READING_WORDS_PER_MINUTE),
    totalSceneCount: activeScenes.length,
    totalEventCount: activeEvents.length,
    openSignalCount,
    openReviewCount,
    openContinuityCount,
    unreviewedCanonCount: canonCounts.unreviewed,
    deferredCanonCount: canonCounts.deferred,
    staleEvidenceCount: canonCounts.staleEvidence,
    knowledgeConflictCount: canonCounts.knowledgeConflict,
    emptyChapterCount,
    unscenedChapterCount,
    chapters,
  };
}
