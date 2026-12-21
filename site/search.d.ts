export interface SearchIndex {
  docs: { id: string; name: string; license: string; url: string }[];
}
export interface Result {
  id: string;
  name: string;
  description: string;
  license: string;
  repo: string;
  url: string;
  hasScripts: boolean;
  caution: boolean;
  goal?: string;
  why: string;
}
export function tokenize(text: string): string[];
export function createIndex(data: unknown): SearchIndex;
export function search(
  index: SearchIndex,
  query: string,
  limit?: number,
): { results: Result[]; excluded: string[]; uncovered: string[] };
