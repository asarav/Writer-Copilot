import type {
  ResearchNote,
  ResearchNoteSource,
  ResearchSource,
  ResearchSourceType,
  ResearchTargetKind,
} from "@writer-copilot/contracts";

export const RESEARCH_SOURCE_TYPES: ResearchSourceType[] = [
  "book",
  "article",
  "website",
  "interview",
  "archive",
  "other",
];

export const RESEARCH_SOURCE_TYPE_LABELS: Record<ResearchSourceType, string> = {
  book: "Book",
  article: "Article",
  website: "Website",
  interview: "Interview",
  archive: "Archive",
  other: "Other",
};

export const RESEARCH_TARGET_KINDS: ResearchTargetKind[] = ["document", "entity", "scene", "event"];

export const RESEARCH_TARGET_KIND_LABELS: Record<ResearchTargetKind, string> = {
  document: "Chapter",
  entity: "Entity",
  scene: "Scene",
  event: "Event",
};

type CitationFields = Pick<
  ResearchSource | ResearchNoteSource,
  "title" | "author" | "publisher" | "url" | "publishedLabel" | "accessedLabel" | "locator"
>;

export function formatCitation(source: CitationFields): string {
  const parts = [
    source.author ? `${source.author}.` : null,
    source.title ? `${source.title}.` : null,
    source.publisher ? `${source.publisher}.` : null,
    source.publishedLabel ? `Published ${source.publishedLabel}.` : null,
    source.url || null,
    source.locator ? `Locator: ${source.locator}.` : null,
    source.accessedLabel ? `Accessed ${source.accessedLabel}.` : null,
  ].filter((part): part is string => Boolean(part));
  return parts.join(" ");
}

export function formatResearchNoteText(note: ResearchNote): string {
  const lines = [
    note.title,
    `Certainty: ${note.certainty}`,
    note.question ? `Question: ${note.question}` : null,
    `Finding: ${note.finding}`,
    note.intendedUse ? `Intended use: ${note.intendedUse}` : null,
    note.uncertainty ? `Uncertainty: ${note.uncertainty}` : null,
    note.sources.length > 0 ? "Sources:" : null,
    ...note.sources.map((source) => {
      const citation = formatCitation(source);
      const detail = [source.linkLocator, source.excerpt].filter(Boolean).join(" — ");
      return `- ${citation}${detail ? ` (${detail})` : ""}${source.archived ? " [archived]" : ""}`;
    }),
    note.links.length > 0 ? "Linked records:" : null,
    ...note.links.map(
      (link) =>
        `- ${RESEARCH_TARGET_KIND_LABELS[link.kind]}: ${link.title}${link.archived ? " [archived]" : ""}`,
    ),
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}
