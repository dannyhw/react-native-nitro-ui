import { useMemo } from 'react';
import { ContextMenu, ListItem, type MenuGroup } from 'react-native-nitro-ui';

import { noteDateLabel } from './dates';
import { icons } from './icons';
import { notePreview, noteTitle, type Note } from './model';

type NoteRowProps = {
  note: Note;
  onOpen: (noteId: number) => void;
  onSelect: (note: Note, id: 'pin' | 'move' | 'delete') => void;
};

/** A note row: the title's first line, a preview, the age, and a long-press menu. */
export function NoteRow({ note, onOpen, onSelect }: NoteRowProps) {
  const title = noteTitle(note.body);
  const preview = notePreview(note.body);

  const group = useMemo<MenuGroup>(
    () => ({
      actions: [
        {
          id: 'pin',
          title: note.pinned ? 'Unpin' : 'Pin to top',
          systemImage: note.pinned ? icons.unpin.ios : icons.pin.ios,
          androidIcon: icons.pin.android,
        },
        {
          id: 'move',
          title: 'Move to folder',
          systemImage: icons.move.ios,
          androidIcon: icons.move.android,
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
    [note.pinned]
  );

  return (
    <ContextMenu
      title={title}
      group={group}
      onSelect={(id) => onSelect(note, id as 'pin' | 'move' | 'delete')}
    >
      <ListItem
        title={title}
        subtitle={preview === '' ? undefined : preview}
        value={noteDateLabel(note.updatedAt)}
        accessibilityLabel={preview === '' ? title : `${title}, ${preview}`}
        onPress={() => onOpen(note.id)}
      />
    </ContextMenu>
  );
}
