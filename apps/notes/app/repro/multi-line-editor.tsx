import { Text, TextInput, View } from 'react-native';
import { TextField } from 'react-native-nitro-ui';

import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles, useColors } from '../../src/theme';

const LONG = 'Line one\n'.repeat(40);

/**
 * The editor is a multi-line field that fills the screen and scrolls its own
 * text, with a row pinned below it: the box is Yoga's, so the field has to stop
 * at the box rather than push the row off the screen.
 */
export default function MultiLineEditorRepro() {
  const colors = useColors();
  return (
    <DevOnly>
      <View style={styles.reproBody}>
        <ReproNote>
          nitro-ui TextField, multiline, flex: 1 in the bordered box.
        </ReproNote>
      </View>
      <View style={{ flex: 1, borderWidth: 1 }}>
        <TextField defaultValue={LONG} multiline style={styles.editor} />
      </View>
      <View style={styles.reproBody}>
        <ReproNote>The same in React Native, inside a fixed row.</ReproNote>
        <TextInput
          defaultValue={LONG}
          multiline
          style={[{ height: 80, borderWidth: 1 }, { color: colors.text }]}
        />
      </View>
      <View style={{ height: 44, borderWidth: 1, justifyContent: 'center' }}>
        <Text style={[{ paddingHorizontal: 16 }, { color: colors.text }]}>
          the row that must stay visible
        </Text>
      </View>
    </DevOnly>
  );
}
