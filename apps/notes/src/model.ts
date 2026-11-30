export type Folder = {
  id: number;
  name: string;
  createdAt: number;
};

export type Note = {
  id: number;
  folderId: number;
  body: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
};

export type SortKey = 'updated' | 'created' | 'title';

export const SORTS: { id: SortKey; title: string }[] = [
  { id: 'updated', title: 'Recently edited' },
  { id: 'created', title: 'Recently created' },
  { id: 'title', title: 'Title A-Z' },
];

/** The first line is the title: the app stores one text and never a second field. */
export function noteTitle(body: string): string {
  const line = body.split('\n').find((candidate) => candidate.trim() !== '');
  return line?.trim() ?? 'New note';
}

/** Everything after the title's line, collapsed to one line for a row's subtitle. */
export function notePreview(body: string): string {
  const lines = body.split('\n');
  const firstLine = lines.findIndex((candidate) => candidate.trim() !== '');
  if (firstLine < 0) return '';
  return lines
    .slice(firstLine + 1)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesSearch(note: Note, query: string): boolean {
  if (query.trim() === '') return true;
  const needle = query.trim().toLowerCase();
  return (
    noteTitle(note.body).toLowerCase().includes(needle) ||
    note.body.toLowerCase().includes(needle)
  );
}

export function compareNotes(a: Note, b: Note, sort: SortKey): number {
  switch (sort) {
    case 'created':
      return b.createdAt - a.createdAt;
    case 'title':
      return noteTitle(a.body).localeCompare(noteTitle(b.body), undefined, {
        sensitivity: 'base',
      });
    case 'updated':
      return b.updatedAt - a.updatedAt;
  }
}
