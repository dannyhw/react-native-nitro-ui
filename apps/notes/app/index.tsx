import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  AlertDialog,
  ContextMenu,
  Form,
  IconButton,
  ListItem,
  type MenuGroup,
} from 'react-native-nitro-ui';

import { icons } from '../src/icons';
import { fire } from '../src/fire';
import type { Folder } from '../src/model';
import { FolderSheet } from '../src/sheets';
import { useNotes } from '../src/store';
import { styles } from '../src/theme';

export default function FoldersScreen() {
  const router = useRouter();
  const { foldersWithCounts, notes, createFolder, renameFolder, deleteFolder } =
    useNotes();
  const [sheet, setSheet] = useState<
    { mode: 'create' } | { mode: 'rename'; folder: Folder } | null
  >(null);
  const [pendingDelete, setPendingDelete] = useState<{
    folder: Folder;
    noteCount: number;
  } | null>(null);

  const folderMenu = (): MenuGroup => ({
    actions: [
      {
        id: 'rename',
        title: 'Rename',
        systemImage: icons.rename.ios,
        androidIcon: icons.rename.android,
      },
    ],
    sections: [
      {
        id: 'danger',
        items: [
          {
            id: 'delete',
            title: 'Delete folder',
            destructive: true,
            systemImage: icons.trash.ios,
            androidIcon: icons.trash.android,
          },
        ],
      },
    ],
  });

  const headerRight = useMemo(
    () => (
      <View style={styles.headerRow}>
        {__DEV__ ? (
          <IconButton
            accessibilityLabel="Repros"
            systemImage={icons.flask.ios}
            androidIcon={icons.flask.android}
            onPress={() => router.push('/repro')}
          />
        ) : null}
        <IconButton
          accessibilityLabel="New folder"
          systemImage={icons.add.ios}
          androidIcon={icons.add.android}
          onPress={() => setSheet({ mode: 'create' })}
        />
      </View>
    ),
    [router]
  );

  return (
    <>
      <Stack.Screen options={{ headerRight: () => headerRight }} />
      <Form style={styles.screen}>
        <Form.Section title="Library">
          <ListItem
            title="All notes"
            value={String(notes.length)}
            accessory="disclosure"
            systemImage={icons.folder.ios}
            androidIcon={icons.folder.android}
            onPress={() => router.push('/notes/all')}
          />
        </Form.Section>
        <Form.Section
          title="Folders"
          footer="Long press a folder to rename or delete it. Everything here stays on this device."
        >
          {foldersWithCounts.map((folder) => (
            <ContextMenu
              key={folder.id}
              title={folder.name}
              group={folderMenu()}
              onSelect={(id) => {
                if (id === 'rename') {
                  setSheet({ mode: 'rename', folder });
                } else if (id === 'delete') {
                  setPendingDelete({
                    folder,
                    noteCount: folder.noteCount,
                  });
                }
              }}
            >
              <ListItem
                title={folder.name}
                value={String(folder.noteCount)}
                accessory="disclosure"
                systemImage={icons.folder.ios}
                androidIcon={icons.folder.android}
                onPress={() => router.push(`/notes/${folder.id}`)}
              />
            </ContextMenu>
          ))}
        </Form.Section>
      </Form>

      <FolderSheet
        mode={sheet?.mode ?? 'create'}
        initialName={sheet?.mode === 'rename' ? sheet.folder.name : ''}
        isPresented={sheet != null}
        onDismiss={() => setSheet(null)}
        onSubmit={(name) => {
          if (sheet?.mode === 'rename') {
            fire(renameFolder(sheet.folder.id, name));
          } else {
            fire(createFolder(name));
          }
        }}
      />

      <AlertDialog
        isPresented={pendingDelete != null}
        onIsPresentedChange={(presented) => {
          if (!presented) setPendingDelete(null);
        }}
        title={`Delete “${pendingDelete?.folder.name ?? ''}”?`}
        message={`${pendingDelete?.noteCount ?? 0} notes in this folder will be deleted too.`}
        actions={[
          { id: 'cancel', title: 'Cancel', role: 'cancel' },
          { id: 'delete', title: 'Delete folder', role: 'destructive' },
        ]}
        onAction={(id) => {
          if (id === 'delete' && pendingDelete != null) {
            fire(deleteFolder(pendingDelete.folder.id));
          }
          setPendingDelete(null);
        }}
      />
    </>
  );
}
