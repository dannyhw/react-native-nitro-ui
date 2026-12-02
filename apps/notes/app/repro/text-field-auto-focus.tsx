import { useEffect, useRef, useState } from 'react';
import { Button as RNButton, TextInput, View } from 'react-native';
import { TextField, type TextFieldHandle } from 'react-native-nitro-ui';

import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles, useColors } from '../../src/theme';

/**
 * A notes app opens an empty note with the caret already in the field. React
 * Native's `TextInput` does that with `autoFocus`; the library's field has no
 * such prop, so the screen asks for focus itself, after a delay.
 */
export default function TextFieldAutoFocusRepro() {
  const [field, setField] = useState<TextFieldHandle | null>(null);
  const asked = useRef(false);
  const colors = useColors();

  useEffect(() => {
    if (field == null || asked.current) return;
    asked.current = true;
    // 0 ms does nothing: the view is mounted but not laid out yet.
    setTimeout(() => field.focus(), 150);
  }, [field]);

  return (
    <DevOnly>
      <View style={styles.reproBody}>
        <ReproNote>
          RN TextInput with autoFocus — the caret is here when the screen opens.
        </ReproNote>
        <TextInput
          autoFocus
          placeholder="React Native"
          style={[{ borderWidth: 1, padding: 8 }, { color: colors.text }]}
        />
        <ReproNote>
          nitro-ui TextField, focused by an effect 150 ms after mount — no
          autoFocus prop exists, and the delay is a guess.
        </ReproNote>
        <TextField ref={setField} placeholder="nitro-ui" />
        <RNButton
          title="Focus both again"
          onPress={() => {
            field?.focus();
          }}
        />
      </View>
    </DevOnly>
  );
}
