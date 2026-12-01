import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { mutations, openStore } from './db';
import type { Folder, Note } from './model';

type State = {
  ready: boolean;
  folders: Folder[];
  notes: Note[];
  error: string | null;
};

export type NotesStore = State & {
  /** Folders with their note counts, in the order the list shows them. */
  foldersWithCounts: (Folder & { noteCount: number })[];
  folderName: (folderId: number) => string;
  noteById: (noteId: number) => Note | undefined;
  createFolder: (name: string) => Promise<Folder | undefined>;
  renameFolder: (folderId: number, name: string) => Promise<void>;
  deleteFolder: (folderId: number) => Promise<void>;
  createNote: (folderId: number, pinned?: boolean) => Promise<Note | undefined>;
  saveNoteBody: (noteId: number, body: string) => Promise<void>;
  setPinned: (noteId: number, pinned: boolean) => Promise<void>;
  moveToFolder: (noteId: number, folderId: number) => Promise<void>;
  deleteNote: (noteId: number) => Promise<void>;
  /** Drops a composed note that is still empty, which is how compose is undone. */
  discardEmptyNote: (noteId: number) => Promise<void>;
};

const NotesContext = createContext<NotesStore | null>(null);

/**
 * The whole library in memory, mirrored into SQLite on every change: a notes
 * library is small enough to hold, and the screens then read synchronously while
 * they type.
 */
export function NotesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({
    ready: false,
    folders: [],
    notes: [],
    error: null,
  });
  const handle = useRef<Awaited<ReturnType<typeof openStore>>['handle'] | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    openStore()
      .then((store) => {
        handle.current = store.handle;
        if (!cancelled) {
          setState({ ready: true, ...store.loaded, error: null });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            error: error instanceof Error ? error.message : String(error),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const createFolder = useCallback(async (name: string) => {
    const store = handle.current;
    if (store == null) return undefined;
    const folder = await mutations.insertFolder(store, name.trim());
    setState((current) => ({
      ...current,
      folders: [...current.folders, folder].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    }));
    return folder;
  }, []);

  const renameFolder = useCallback(async (folderId: number, name: string) => {
    const store = handle.current;
    const trimmed = name.trim();
    if (store == null || trimmed === '') return;
    await mutations.renameFolder(store, folderId, trimmed);
    setState((current) => ({
      ...current,
      folders: current.folders
        .map((folder) =>
          folder.id === folderId ? { ...folder, name: trimmed } : folder
        )
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        ),
    }));
  }, []);

  const deleteFolder = useCallback(async (folderId: number) => {
    const store = handle.current;
    if (store == null) return;
    await mutations.deleteFolder(store, folderId);
    setState((current) => ({
      ...current,
      folders: current.folders.filter((folder) => folder.id !== folderId),
      notes: current.notes.filter((note) => note.folderId !== folderId),
    }));
  }, []);

  const createNote = useCallback(async (folderId: number, pinned = false) => {
    const store = handle.current;
    if (store == null) return undefined;
    const note = await mutations.insertNote(store, folderId, '', pinned);
    setState((current) => ({ ...current, notes: [note, ...current.notes] }));
    return note;
  }, []);

  const saveNoteBody = useCallback(async (noteId: number, body: string) => {
    const store = handle.current;
    if (store == null) return;
    const updatedAt = Date.now();
    setState((current) => ({
      ...current,
      notes: current.notes.map((note) =>
        note.id === noteId ? { ...note, body, updatedAt } : note
      ),
    }));
    await mutations.saveBody(store, noteId, body, updatedAt);
  }, []);

  const setPinned = useCallback(async (noteId: number, pinned: boolean) => {
    const store = handle.current;
    if (store == null) return;
    setState((current) => ({
      ...current,
      notes: current.notes.map((note) =>
        note.id === noteId ? { ...note, pinned } : note
      ),
    }));
    await mutations.setPinned(store, noteId, pinned);
  }, []);

  const moveToFolder = useCallback(async (noteId: number, folderId: number) => {
    const store = handle.current;
    if (store == null) return;
    setState((current) => ({
      ...current,
      notes: current.notes.map((note) =>
        note.id === noteId ? { ...note, folderId } : note
      ),
    }));
    await mutations.moveToFolder(store, noteId, folderId);
  }, []);

  const deleteNote = useCallback(async (noteId: number) => {
    const store = handle.current;
    if (store == null) return;
    setState((current) => ({
      ...current,
      notes: current.notes.filter((note) => note.id !== noteId),
    }));
    await mutations.deleteNote(store, noteId);
  }, []);

  const discardEmptyNote = useCallback(async (noteId: number) => {
    const store = handle.current;
    if (store == null) return;
    if (!(await mutations.discardEmptyNote(store, noteId))) return;
    setState((current) => ({
      ...current,
      notes: current.notes.filter((note) => note.id !== noteId),
    }));
  }, []);

  const value = useMemo<NotesStore>(() => {
    const counts = new Map<number, number>();
    for (const note of state.notes) {
      counts.set(note.folderId, (counts.get(note.folderId) ?? 0) + 1);
    }
    return {
      ...state,
      foldersWithCounts: state.folders.map((folder) => ({
        ...folder,
        noteCount: counts.get(folder.id) ?? 0,
      })),
      folderName: (folderId) =>
        state.folders.find((folder) => folder.id === folderId)?.name ?? 'Notes',
      noteById: (noteId) => state.notes.find((note) => note.id === noteId),
      createFolder,
      renameFolder,
      deleteFolder,
      createNote,
      saveNoteBody,
      setPinned,
      moveToFolder,
      deleteNote,
      discardEmptyNote,
    };
  }, [
    state,
    createFolder,
    renameFolder,
    deleteFolder,
    createNote,
    saveNoteBody,
    setPinned,
    moveToFolder,
    deleteNote,
    discardEmptyNote,
  ]);

  return (
    <NotesContext.Provider value={value}>{children}</NotesContext.Provider>
  );
}

export function useNotes(): NotesStore {
  const store = useContext(NotesContext);
  if (store == null) {
    throw new Error('useNotes must be used inside <NotesProvider>');
  }
  return store;
}
