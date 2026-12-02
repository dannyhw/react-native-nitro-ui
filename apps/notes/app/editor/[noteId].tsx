import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share, Text, View } from 'react-native';
import {
  AlertDialog,
  Menu,
  Switch,
  TextField,
  type MenuGroup,
  type TextFieldHandle,
} from 'react-native-nitro-ui';

import { fullDateLabel } from '../../src/dates';
import { fire } from '../../src/fire';
import { icons } from '../../src/icons';
import { noteTitle } from '../../src/model';
import { MoveSheet } from '../../src/sheets';
import { useNotes } from '../../src/store';
import { styles, useColors } from '../../src/theme';

const AUTOSAVE_AFTER_MS = 500;

export default function EditorScreen() {
  const { noteId, compose } = useLocalSearchParams<{
    noteId: string;
    compose?: string;
  }>();
  const router = useRouter();
  const colors = useColors();
  const {
    ready,
    noteById,
    folders,
    folderName,
    saveNoteBody,
    setPinned,
    moveToFolder,
    deleteNote,
    discardEmptyNote,
  } = useNotes();

  const id = Number(noteId);
  const note = noteById(id);

  const [title, setTitle] = useState(() =>
    note == null ? 'Note' : noteTitle(note.body)
  );
  const [field, setField] = useState<TextFieldHandle | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);

  const unsaved = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    const body = unsaved.current;
    if (body == null) return;
    unsaved.current = null;
    fire(saveNoteBody(id, body));
    setTitle(noteTitle(body));
  }, [id, saveNoteBody]);

  const onChangeText = useCallback(
    (text: string) => {
      unsaved.current = text;
      if (timer.current != null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, AUTOSAVE_AFTER_MS);
    },
    [flush]
  );

  // Navigating back, or to another screen, is a save point.
  useFocusEffect(useCallback(() => () => flush(), [flush]));

  // The field is uncontrolled, so leaving the screen is also when an unflushed
  // edit would otherwise be dropped.
  useEffect(() => flush, [flush]);

  // Compose inserts a row so the editor has an id to open. Closing a note that
  // was never written to takes it back out.
  useEffect(() => {
    if (compose == null) return;
    return () => fire(discardEmptyNote(id));
  }, [compose, id, discardEmptyNote]);

  // `compose` is a route flag set by the compose button: this note is one the
  // user started here, and that is the only case that asks for the caret.
  const isCompose = compose != null;

  // The field has no `autoFocus`, so the caret is asked for once, a beat after
  // the screen arrives. Nothing else — not an autosave, not the pin switch —
  // may take focus back from the user.
  const caretAsked = useRef(false);
  useEffect(() => {
    if (field == null || !isCompose || caretAsked.current) return;
    caretAsked.current = true;
    const started = setTimeout(() => field.focus(), 150);
    return () => clearTimeout(started);
  }, [field, isCompose]);

  const headerMenu = useMemo<MenuGroup>(
    () => ({
      actions: [
        {
          id: 'pin',
          title: note?.pinned ? 'Unpin' : 'Pin to top',
          checked: note?.pinned ?? false,
          systemImage: note?.pinned ? icons.unpin.ios : icons.pin.ios,
          androidIcon: icons.pin.android,
        },
        {
          id: 'move',
          title: 'Move to folder',
          systemImage: icons.move.ios,
          androidIcon: icons.move.android,
        },
        {
          id: 'share',
          title: 'Share',
          systemImage: icons.share.ios,
          androidIcon: icons.share.android,
        },
      ],
      sections: [
        {
          id: 'danger',
          items: [
            {
              id: 'delete',
              title: 'Delete note',
              destructive: true,
              systemImage: icons.trash.ios,
              androidIcon: icons.trash.android,
            },
          ],
        },
      ],
    }),
    [note?.pinned]
  );

  const onMenuAction = useCallback(
    (action: string) => {
      if (note == null) return;
      if (action === 'pin') fire(setPinned(id, !note.pinned));
      if (action === 'move') setMoveOpen(true);
      if (action === 'share') {
        fire(Share.share({ title: noteTitle(note.body), message: note.body }));
      }
      if (action === 'delete') setPendingDelete(true);
    },
    [id, note, setPinned]
  );

  const headerRight = useMemo(
    () => (
      <View style={styles.headerRow}>
        <Menu
          title="More"
          accessibilityLabel="Note options"
          variant="text"
          systemImage={icons.more.ios}
          androidIcon={icons.more.android}
          group={headerMenu}
          onSelect={onMenuAction}
        />
      </View>
    ),
    [headerMenu, onMenuAction]
  );

  if (!ready) return null;

  if (note == null) {
    return (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: colors.text }]}>
          This note is gone
        </Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => headerRight,
        }}
      />
      <View style={styles.screen}>
        <View style={styles.editorWrap}>
          <TextField
            ref={setField}
            defaultValue={note.body}
            multiline
            placeholder="Start typing. The first line becomes the title."
            accessibilityLabel="Note body"
            style={styles.editor}
            onChangeText={onChangeText}
          />
        </View>
        <View style={styles.controlRow}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>
            Pin to top
          </Text>
          <Switch
            value={note.pinned}
            accessibilityLabel="Pin to top"
            onValueChange={(pinned) => fire(setPinned(id, pinned))}
          />
        </View>
        <Text style={[styles.meta, { color: colors.secondaryText }]}>
          {fullDateLabel(note.updatedAt)} · {folderName(note.folderId)}
        </Text>
      </View>

      <MoveSheet
        isPresented={moveOpen}
        title={`Move “${noteTitle(note.body)}”`}
        folders={folders}
        currentFolderId={note.folderId}
        onDismiss={() => setMoveOpen(false)}
        onPick={(folderId) => fire(moveToFolder(id, folderId))}
      />

      <AlertDialog
        isPresented={pendingDelete}
        onIsPresentedChange={setPendingDelete}
        title="Delete this note?"
        message={noteTitle(note.body)}
        actions={[
          { id: 'cancel', title: 'Cancel', role: 'cancel' },
          { id: 'delete', title: 'Delete', role: 'destructive' },
        ]}
        onAction={(action) => {
          setPendingDelete(false);
          if (action === 'delete') {
            // The screen leaves before the note is gone, so it never has to
            // draw itself as missing, and the edit it dropped goes with it.
            router.back();
            unsaved.current = null;
            if (timer.current != null) clearTimeout(timer.current);
            fire(deleteNote(id));
          }
        }}
      />
    </>
  );
}
