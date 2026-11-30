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

/**
 * The same Menu, in the body of a pushed screen, so the header can be ruled in
 * or out as the trigger.
 */
export default function BodyMenuRepro() {
  return (
    <DevOnly>
      <View style={styles.reproBody}>
        <ReproNote>A Menu in the body of a pushed screen.</ReproNote>
        <Menu title="Sort" variant="text" group={group} />
      </View>
    </DevOnly>
  );
}
