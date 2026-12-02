import { useRouter } from 'expo-router';
import { Button as RNButton, Text, View } from 'react-native';
import { ListItem } from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';
import { styles, useColors } from '../../src/theme';

/** Screen B: one control of its own, so the return goes back to A. */
export default function FrozenB() {
  const router = useRouter();
  const colors = useColors();
  return (
    <DevOnly>
      <View style={styles.reproBody}>
        <Text style={{ color: colors.text }}>Screen B</Text>
        <RNButton title="Go back to A" onPress={() => router.back()} />
      </View>
      <ListItem title="A row on B" subtitle="visible?" value="B" />
    </DevOnly>
  );
}
