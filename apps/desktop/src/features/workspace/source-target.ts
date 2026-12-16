export interface SourceTarget {
  documentId: string;
  blockIndex: number;
  excerpt: string;
  revisionId?: string | null;
  charStart?: number | null;
  charEnd?: number | null;
  surface?: string | null;
  /** Open the chapter without running a passage search, for chapter-wide records. */
  noSearch?: boolean;
}

export type SourceOpenHandler = (target: SourceTarget) => void;

export function findQueryForExcerpt(excerpt: string): string {
  return excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60);
}

export async function resolveSourceRevision<T extends { revisionId: string | null }>(
  target: Pick<SourceTarget, "revisionId">,
  loadDocument: () => Promise<T>,
): Promise<{ stale: false; content: T | null } | { stale: true; content: T }> {
  if (!target.revisionId) return { stale: false, content: null };
  const content = await loadDocument();
  if (content.revisionId !== target.revisionId) return { stale: true, content };
  return { stale: false, content };
}
