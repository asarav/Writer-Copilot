import type { TrimSize } from "@coauthor/contracts";

export interface TrimOption {
  value: TrimSize;
  label: string;
}

export const TRIM_OPTIONS: readonly TrimOption[] = [
  { value: "trade", label: "Trade (6 × 9 in)" },
  { value: "a5", label: "A5 (148 × 210 mm)" },
  { value: "letter", label: "Letter (8.5 × 11 in)" },
  { value: "a4", label: "A4 (210 × 297 mm)" },
];

export const BODY_FONT_SIZES = [9, 10, 11, 12, 13, 14] as const;
export const LINE_HEIGHTS = [120, 130, 140, 150, 160, 170, 180] as const;

export const PUBLICATION_TEXT_LIMITS = {
  title: 200,
  author: 200,
  publisher: 200,
  rights: 500,
  language: 35,
  dedication: 1000,
  acknowledgments: 4000,
  aboutAuthor: 2000,
} as const;

export function trimLabel(trimSize: TrimSize): string {
  return TRIM_OPTIONS.find((option) => option.value === trimSize)?.label ?? trimSize;
}

export function characterCount(value: string): number {
  return [...value].length;
}
