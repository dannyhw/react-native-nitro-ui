import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import {
  BottomSheet,
  Button,
  ListItem,
  TextField,
  type TextFieldHandle,
} from 'react-native-nitro-ui';

import { styles, useColors } from './theme';

// Neither field has an `autoFocus`, so a sheet asks for focus itself once the
// sheet is up; without this the first tap lands on the sheet, not the keyboard.
function useFocusWhenPresented(
  field: TextFieldHandle | null,
  isPresented: boolean
) {
  useEffect(() => {
    if (!isPresented) return;
    const timer = setTimeout(() => field?.focus(), 120);
    return () => clearTimeout(timer);
  }, [field, isPresented]);
}

type FolderSheetProps = {
  mode: 'create' | 'rename';
  initialName?: string;
  isPresented: boolean;
  onDismiss: () => void;
  onSubmit: (name: string) => void;
};

/** New folder and rename folder: one field, one button, the platform's own sheet. */
export function FolderSheet({
  mode,
  initialName = '',
  isPresented,
  onDismiss,
  onSubmit,
}: FolderSheetProps) {
  const colors = useColors();
  const [name, setName] = useState(initialName);
  const [field, setField] = useState<TextFieldHandle | null>(null);
  useFocusWhenPresented(field, isPresented);

  const submit = () => {
    if (name.trim() === '') return;
    onSubmit(name);
    onDismiss();
  };

  return (
    <BottomSheet
      // The sheet's children mount only while it is up, so this reset is what
      // makes each presentation start from the folder it was opened for.
      key={`${mode}-${initialName}`}
      isPresented={isPresented}
      onIsPresentedChange={(presented) => {
        if (!presented) onDismiss();
      }}
      onDismiss={() => {
        setName(initialName);
        onDismiss();
      }}
      accessibilityLabel={mode === 'create' ? 'New folder' : 'Rename folder'}
      detents={['fit']}
    >
      <View style={styles.sheetBody}>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>
          {mode === 'create' ? 'New folder' : 'Rename folder'}
        </Text>
        <View style={styles.sheetField}>
          <TextField
            ref={setField}
            defaultValue={initialName}
            placeholder="Folder name"
            returnKeyType="done"
            autoCapitalize="words"
            accessibilityLabel="Folder name"
            onChangeText={setName}
            onSubmitEditing={submit}
          />
        </View>
        <View style={styles.sheetActions}>
          <Button
            title={mode === 'create' ? 'Create folder' : 'Rename'}
            variant="filled"
            size="large"
            disabled={name.trim() === ''}
            onPress={submit}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

type MoveSheetProps = {
  isPresented: boolean;
  title: string;
  folders: { id: number; name: string }[];
  currentFolderId: number;
  onDismiss: () => void;
  onPick: (folderId: number) => void;
};

/** Move-to-folder: the rows are the answer, so there is no OK button. */
export function MoveSheet({
  isPresented,
  title,
  folders,
  currentFolderId,
  onDismiss,
  onPick,
}: MoveSheetProps) {
  const colors = useColors();
  const rows = useMemo(
    () =>
      folders.map((folder) => {
        const isCurrent = folder.id === currentFolderId;
        return (
          <ListItem
            key={folder.id}
            title={folder.name}
            value={isCurrent ? 'Current' : undefined}
            disabled={isCurrent}
            accessibilityLabel={`Move to ${folder.name}`}
            onPress={() => {
              onPick(folder.id);
              onDismiss();
            }}
          />
        );
      }),
    [folders, currentFolderId, onPick, onDismiss]
  );

  return (
    <BottomSheet
      isPresented={isPresented}
      onIsPresentedChange={(presented) => {
        if (!presented) onDismiss();
      }}
      onDismiss={onDismiss}
      accessibilityLabel={title}
      detents={['fit', 'large']}
    >
      <View style={styles.sheetBody}>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
        {rows}
      </View>
    </BottomSheet>
  );
}
