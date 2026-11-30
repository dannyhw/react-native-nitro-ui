import { Link } from 'expo-router';
import { FlatList } from 'react-native';
import { ListItem } from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';

const probes = [
  {
    slug: 'frozen-a',
    name: 'Background and return',
    about: 'RN text beside hosted controls, then back',
  },
];

export default function FrozenIndex() {
  return (
    <DevOnly>
      <FlatList
        data={probes}
        keyExtractor={(item) => item.slug}
        renderItem={({ item }) => (
          <Link href={`/repro/${item.slug}`} asChild>
            <ListItem
              title={item.name}
              subtitle={item.about}
              accessory="disclosure"
            />
          </Link>
        )}
      />
    </DevOnly>
  );
}
