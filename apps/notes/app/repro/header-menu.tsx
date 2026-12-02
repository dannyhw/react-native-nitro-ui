import { Stack } from 'expo-router';
import { View } from 'react-native';
import { Menu, type MenuGroup } from 'react-native-nitro-ui';

import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles } from '../../src/theme';

const group: MenuGroup = {
  actions: [
    { id: 'one', title: 'Recently edited' },
    { id: 'two', title: 'Title A-Z' },
  ],
};

const headerRight = <Menu title="Sort" variant="text" group={group} />;

/**
 * One `Menu`, and nothing else nitro-ui on the screen, used as `headerRight` of
 * a screen that was pushed onto the stack: the smallest form of a report about a
 * control in an app bar.
 */
export default function HeaderMenuRepro() {
  return (
    <DevOnly>
      <Stack.Screen
        options={{
          title: 'Menu only',
          headerRight: () => headerRight,
        }}
      />
      <View style={styles.reproBody}>
        <ReproNote>
          One Menu in the app bar of a pushed screen, and nothing else.
        </ReproNote>
      </View>
    </DevOnly>
  );
}
