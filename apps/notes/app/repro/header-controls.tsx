import { Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { IconButton, Menu, type MenuGroup } from 'react-native-nitro-ui';

import { icons } from '../../src/icons';
import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles } from '../../src/theme';

const group: MenuGroup = {
  actions: [
    { id: 'one', title: 'Recently edited' },
    { id: 'two', title: 'Title A-Z' },
  ],
};

/**
 * The app bar's buttons are nitro-ui controls: the same ones the notes list puts
 * in its header, on a screen of their own.
 */
export default function HeaderControlsRepro() {
  return (
    <DevOnly>
      <Stack.Screen
        options={{
          title: 'Header',
          headerRight: () => (
            <View style={styles.headerRow}>
              <Menu title="Sort" variant="text" group={group} />
              <IconButton
                accessibilityLabel="Sort (glyph only)"
                systemImage={icons.sort.ios}
                androidIcon={icons.sort.android}
                variant="standard"
              />
              <IconButton
                accessibilityLabel="New note"
                systemImage={icons.compose.ios}
                androidIcon={icons.compose.android}
                variant="standard"
              />
              <Pressable
                accessibilityLabel="React Native button"
                onPress={() => {}}
                style={{ paddingHorizontal: 8 }}
              >
                <Text>RN</Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <View style={styles.reproBody}>
        <ReproNote>
          Menu, two IconButtons and a React Native Pressable, left to right, in
          the app bar. Each should be tappable and read at its own size.
        </ReproNote>
      </View>
    </DevOnly>
  );
}
