import { Stack } from 'expo-router';
import { ScrollView, TextInput, View } from 'react-native';
import { TextField } from 'react-native-nitro-ui';

import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles, useColors } from '../../src/theme';

const SHORT = 'First line\nSecond line';

/**
 * The editor is a multi-line field given the rest of the screen with
 * `flex: 1`. With less text than the box holds, the text should start at the
 * top of the box; React Native's own multi-line input in the same box is the
 * comparison.
 */
export default function MultiLineEditorRepro() {
  const colors = useColors();
  return (
    <DevOnly>
      <Stack.Screen
        options={{ title: 'Multi-line field', headerLargeTitle: false }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ flexGrow: 1 }}
        scrollEnabled={false}
      >
        <View style={styles.reproBody}>
          <ReproNote>nitro-ui TextField, multiline, flex: 1.</ReproNote>
        </View>
        <View style={{ flex: 1, borderWidth: 1, borderColor: colors.text }}>
          <TextField defaultValue={SHORT} multiline style={styles.editor} />
        </View>
        <View style={styles.reproBody}>
          <ReproNote>React Native TextInput, multiline, flex: 1.</ReproNote>
        </View>
        <View style={{ flex: 1, borderWidth: 1, borderColor: colors.text }}>
          <TextInput
            defaultValue={SHORT}
            multiline
            style={[styles.editor, { color: colors.text }]}
          />
        </View>
      </ScrollView>
    </DevOnly>
  );
}
