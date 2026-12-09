/** Text from a sender or another account, kept to a length the list can show and storage can afford. */
export const MAX_TEXT = { title: 1000, name: 200, snippet: 500 } as const;

export function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
