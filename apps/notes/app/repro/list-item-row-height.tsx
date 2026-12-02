import { ScrollView, Text, View } from 'react-native';
import { ListItem } from 'react-native-nitro-ui';

import { DevOnly, ReproNote } from '../../src/dev-only';
import { styles, useColors } from '../../src/theme';

const LONG =
  'Olive oil, rye flour, coffee, lemons, feta, the good butter, and a bag of the ' +
  'flatbread from the place on the corner that closes early on Sundays.';

/**
 * A notes row shows the note's first lines. The item draws one line per slot and
 * truncates, so the same text in a React Native `Text` says more.
 */
export default function ListItemRowHeightRepro() {
  const colors = useColors();
  return (
    <DevOnly>
      <ScrollView>
        <View style={styles.reproBody}>
          <ReproNote>
            ListItem: the subtitle is one line, whatever the text is.
          </ReproNote>
        </View>
        <ListItem title="Groceries" subtitle={LONG} value="now" />
        <View style={styles.reproBody}>
          <ReproNote>
            The same text in a React Native Text, three lines, same width.
          </ReproNote>
          <Text numberOfLines={3} style={{ color: colors.text }}>
            {LONG}
          </Text>
        </View>
      </ScrollView>
    </DevOnly>
  );
}
