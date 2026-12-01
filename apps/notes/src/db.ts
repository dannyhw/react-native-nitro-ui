import * as SQLite from 'expo-sqlite';

import type { Folder, Note } from './model';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_folder ON notes(folder_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

type FolderRow = { id: number; name: string; created_at: number };
type NoteRow = {
  id: number;
  folder_id: number;
  body: string;
  pinned: number;
  created_at: number;
  updated_at: number;
};

function toFolder(row: FolderRow): Folder {
  return { id: row.id, name: row.name, createdAt: row.created_at };
}

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    folderId: row.folder_id,
    body: row.body,
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * First launch only, so the app has something to read: folders with notes at
 * realistic ages, one pinned, one empty, one with a long body.
 */
async function seed(db: SQLite.SQLiteDatabase) {
  const now = Date.now();
  const folders: [string, number][] = [
    ['Personal', 6 * DAY],
    ['Work', 5 * DAY],
    ['Reading', 2 * DAY],
  ];
  const folderIds: number[] = [];
  for (const [name, age] of folders) {
    const result = await db.runAsync(
      'INSERT INTO folders (name, created_at) VALUES (?, ?)',
      name,
      now - age
    );
    folderIds.push(result.lastInsertRowId);
  }
  const personal = folderIds[0] ?? 1;
  const work = folderIds[1] ?? 2;
  const reading = folderIds[2] ?? 3;
  const notes: [number, string, number, boolean][] = [
    [
      work,
      `Q4 planning\nShip the example apps first: a notes app, then messages.\n\nOpen questions\n- how much of the backend belongs in the app\n- whether the sheet needs a search field of its own`,
      12 * MINUTE,
      true,
    ],
    [
      personal,
      'Groceries\nOlive oil, rye flour, coffee, lemons, feta',
      40 * MINUTE,
      false,
    ],
    [personal, 'Calls home', 3 * HOUR, false],
    [
      work,
      `nitro-ui notes\nEvery control here is the platform's own: the list rows, the search field, the sheet.\n\nA long press on a row is the system context menu, so the lifted preview and the haptic come free.`,
      8 * HOUR,
      false,
    ],
    [
      reading,
      `Records of sand\nChapter four: the coast road, and the tide tables taped to the dashboard.\n\nNote for later: the light is best an hour before the turn.`,
      26 * HOUR,
      false,
    ],
    [reading, 'Ideas', 2 * DAY, false],
    [
      personal,
      `Weekend\nFix the shelf bracket. Book the ferry. Call back about the garage.`,
      3 * DAY,
      false,
    ],
    [
      work,
      `Standup notes\nYesterday: sizing for list rows.\nToday: the notes example app.\nBlockers: none.`,
      4 * DAY,
      false,
    ],
  ];
  for (const [folderId, body, age, pinned] of notes) {
    await db.runAsync(
      'INSERT INTO notes (folder_id, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      folderId,
      body,
      pinned ? 1 : 0,
      now - age - DAY,
      now - age
    );
  }
  await db.runAsync(
    'INSERT INTO meta (key, value) VALUES (?, ?)',
    'seeded',
    '1'
  );
}

export type Loaded = { folders: Folder[]; notes: Note[] };

export type Store = { loaded: Loaded; handle: SQLite.SQLiteDatabase };

export async function openStore(): Promise<Store> {
  const db = await SQLite.openDatabaseAsync('notes.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(SCHEMA);
  const seeded = await db.getFirstAsync<{ value: string | null }>(
    'SELECT value FROM meta WHERE key = ?',
    'seeded'
  );
  if (seeded?.value !== '1') await seed(db);
  return { loaded: await readAll(db), handle: db };
}

async function readAll(db: SQLite.SQLiteDatabase): Promise<Loaded> {
  const folders = await db.getAllAsync<FolderRow>(
    'SELECT id, name, created_at FROM folders ORDER BY name COLLATE NOCASE'
  );
  const notes = await db.getAllAsync<NoteRow>(
    'SELECT id, folder_id, body, pinned, created_at, updated_at FROM notes ORDER BY updated_at DESC'
  );
  return { folders: folders.map(toFolder), notes: notes.map(toNote) };
}

export const mutations = {
  async insertFolder(db: SQLite.SQLiteDatabase, name: string): Promise<Folder> {
    const createdAt = Date.now();
    const result = await db.runAsync(
      'INSERT INTO folders (name, created_at) VALUES (?, ?)',
      name,
      createdAt
    );
    return { id: result.lastInsertRowId, name, createdAt };
  },
  async renameFolder(
    db: SQLite.SQLiteDatabase,
    id: number,
    name: string
  ): Promise<void> {
    await db.runAsync('UPDATE folders SET name = ? WHERE id = ?', name, id);
  },
  /**
   * `ON DELETE CASCADE` removes the notes; the transaction is what makes the
   * folder and its notes go together or not at all.
   */
  async deleteFolder(db: SQLite.SQLiteDatabase, id: number): Promise<void> {
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM folders WHERE id = ?', id);
    });
  },
  async insertNote(
    db: SQLite.SQLiteDatabase,
    folderId: number,
    body: string,
    pinned: boolean
  ): Promise<Note> {
    const now = Date.now();
    const result = await db.runAsync(
      'INSERT INTO notes (folder_id, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      folderId,
      body,
      pinned ? 1 : 0,
      now,
      now
    );
    return {
      id: result.lastInsertRowId,
      folderId,
      body,
      pinned,
      createdAt: now,
      updatedAt: now,
    };
  },
  async saveBody(
    db: SQLite.SQLiteDatabase,
    id: number,
    body: string,
    updatedAt: number
  ): Promise<void> {
    await db.runAsync(
      'UPDATE notes SET body = ?, updated_at = ? WHERE id = ?',
      body,
      updatedAt,
      id
    );
  },
  async setPinned(
    db: SQLite.SQLiteDatabase,
    id: number,
    pinned: boolean
  ): Promise<void> {
    await db.runAsync(
      'UPDATE notes SET pinned = ? WHERE id = ?',
      pinned ? 1 : 0,
      id
    );
  },
  async moveToFolder(
    db: SQLite.SQLiteDatabase,
    id: number,
    folderId: number
  ): Promise<void> {
    await db.runAsync(
      'UPDATE notes SET folder_id = ? WHERE id = ?',
      folderId,
      id
    );
  },
  async deleteNote(db: SQLite.SQLiteDatabase, id: number): Promise<void> {
    await db.runAsync('DELETE FROM notes WHERE id = ?', id);
  },
  async discardEmptyNote(
    db: SQLite.SQLiteDatabase,
    id: number
  ): Promise<boolean> {
    const result = await db.runAsync(
      "DELETE FROM notes WHERE id = ? AND TRIM(body) = ''",
      id
    );
    return result.changes > 0;
  },
};
