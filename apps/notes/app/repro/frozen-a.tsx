import { Link } from 'expo-router';
import { Text, View } from 'react-native';
import { ListItem, SearchField } from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';
import { styles } from '../../src/theme';

/**
 * Screen A of the background-and-return probe: React Native text beside the
 * library's own controls, then a screen pushed on top and a return to here.
 */
export default function FrozenA() {
  return (
    <DevOnly>
      <View style={styles.reproBody}>
        <Text>React Native text: if this is visible and the rows are not,</Text>
        <Text>the screen came back but its hosted controls did not.</Text>
      </View>
      <SearchField defaultValue="still here" accessibilityLabel="Probe field" />
      <ListItem title="Row one" subtitle="visible?" value="1" />
      <ListItem title="Row two" subtitle="visible?" value="2" />
      <Link href="/repro/frozen-b" asChild>
        <ListItem
          title="Open screen B"
          subtitle="then return"
          accessory="disclosure"
        />
      </Link>
    </DevOnly>
  );
}
