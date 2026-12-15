export interface SourceTarget {
  documentId: string;
  blockIndex: number;
  excerpt: string;
  revisionId?: string | null;
  charStart?: number | null;
  charEnd?: number | null;
  surface?: string | null;
}

export type SourceOpenHandler = (target: SourceTarget) => void;

export function findQueryForExcerpt(excerpt: string): string {
  return excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60);
}
