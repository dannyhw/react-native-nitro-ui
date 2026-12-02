import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { SectionList, Text, View } from 'react-native';
import {
  ConfirmationDialog,
  IconButton,
  Menu,
  SearchField,
  type MenuGroup,
} from 'react-native-nitro-ui';

import { icons } from '../../src/icons';
import { fire } from '../../src/fire';
import {
  compareNotes,
  matchesSearch,
  noteTitle,
  SORTS,
  type Note,
  type SortKey,
} from '../../src/model';
import { NoteRow } from '../../src/note-row';
import { MoveSheet } from '../../src/sheets';
import { useNotes } from '../../src/store';
import { styles, useColors } from '../../src/theme';

type Section = { title: string | null; data: Note[] };

export default function NotesListScreen() {
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const router = useRouter();
  const store = useNotes();
  const colors = useColors();
  const {
    notes,
    folders,
    folderName,
    createNote,
    setPinned,
    moveToFolder,
    deleteNote,
  } = store;

  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('updated');
  const [moveTarget, setMoveTarget] = useState<Note | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Note | null>(null);

  const isAll = folderId === 'all';
  const folderKey = isAll ? null : Number(folderId);
  const title = isAll ? 'All notes' : folderName(folderKey ?? -1);

  const visible = useMemo(
    () =>
      notes
        .filter(
          (note) =>
            (folderKey == null || note.folderId === folderKey) &&
            matchesSearch(note, query)
        )
        .sort((a, b) => compareNotes(a, b, sort)),
    [notes, folderKey, query, sort]
  );

  const sections = useMemo<Section[]>(() => {
    const pinned = visible.filter((note) => note.pinned);
    const theRest = visible.filter((note) => !note.pinned);
    if (pinned.length === 0) return [{ title: null, data: theRest }];
    return [
      { title: 'Pinned', data: pinned },
      { title: 'Notes', data: theRest },
    ];
  }, [visible]);

  const sortMenu = useMemo<MenuGroup>(
    () => ({
      actions: SORTS.map((entry) => ({
        id: entry.id,
        title: entry.title,
        checked: entry.id === sort,
      })),
    }),
    [sort]
  );

  const compose = useCallback(async () => {
    const target = folderKey ?? folders[0]?.id;
    if (target == null) return;
    const note = await createNote(target);
    // `compose=1` tells the editor this note was started here: it takes the
    // caret, and an empty one is discarded when the editor closes.
    if (note != null) router.push(`/editor/${note.id}?compose=1`);
  }, [folderKey, folders, createNote, router]);

  const headerRight = useMemo(
    () => (
      <View style={styles.headerRow}>
        <Menu
          title="Sort"
          variant="text"
          systemImage={icons.sort.ios}
          androidIcon={icons.sort.android}
          group={sortMenu}
          onSelect={(id) => setSort(id as SortKey)}
        />
        <IconButton
          accessibilityLabel="New note"
          systemImage={icons.compose.ios}
          androidIcon={icons.compose.android}
          onPress={() => fire(compose())}
        />
      </View>
    ),
    [sortMenu, compose]
  );

  const onRowSelect = useCallback(
    (note: Note, id: 'pin' | 'move' | 'delete') => {
      if (id === 'pin') fire(setPinned(note.id, !note.pinned));
      if (id === 'move') setMoveTarget(note);
      if (id === 'delete') setPendingDelete(note);
    },
    [setPinned]
  );

  const openNote = useCallback(
    (noteId: number) => router.push(`/editor/${noteId}`),
    [router]
  );

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => headerRight,
        }}
      />
      <View style={styles.screen}>
        {/* The large title on iOS is a translucent bar: only a scroll view with
            automatic insets starts below it, so the search row scrolls with the list. */}
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
          ListHeaderComponent={
            <View style={styles.searchRow}>
              <SearchField
                value={query}
                placeholder={isAll ? 'Search all notes' : `Search ${title}`}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Search notes"
                onChangeText={setQuery}
              />
            </View>
          }
          renderItem={({ item }) => (
            <NoteRow note={item} onOpen={openNote} onSelect={onRowSelect} />
          )}
          renderSectionHeader={({ section }) =>
            section.title == null ? null : (
              <Text
                style={[styles.sectionHeader, { color: colors.secondaryText }]}
              >
                {section.title.toUpperCase()}
              </Text>
            )
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {query === '' ? 'No notes here yet' : 'No matches'}
              </Text>
              <Text style={[styles.emptyBody, { color: colors.secondaryText }]}>
                {query === ''
                  ? 'Use the compose button to start one.'
                  : 'Nothing here matches that search.'}
              </Text>
            </View>
          }
        />
      </View>

      <MoveSheet
        isPresented={moveTarget != null}
        title={
          moveTarget == null
            ? 'Move note'
            : `Move “${noteTitle(moveTarget.body)}”`
        }
        folders={folders}
        currentFolderId={moveTarget?.folderId ?? -1}
        onDismiss={() => setMoveTarget(null)}
        onPick={(targetId) => {
          if (moveTarget != null) fire(moveToFolder(moveTarget.id, targetId));
        }}
      />

      <ConfirmationDialog
        isPresented={pendingDelete != null}
        onIsPresentedChange={(presented) => {
          if (!presented) setPendingDelete(null);
        }}
        title="Delete note?"
        message={
          pendingDelete == null ? undefined : noteTitle(pendingDelete.body)
        }
        titleVisibility="visible"
        actions={[
          { id: 'cancel', title: 'Cancel', role: 'cancel' },
          { id: 'delete', title: 'Delete', role: 'destructive' },
        ]}
        onAction={(id) => {
          if (id === 'delete' && pendingDelete != null) {
            fire(deleteNote(pendingDelete.id));
          }
          setPendingDelete(null);
        }}
      />
    </>
  );
}
