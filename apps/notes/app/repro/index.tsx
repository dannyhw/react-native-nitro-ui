import { Link } from 'expo-router';
import { FlatList } from 'react-native';
import { ListItem } from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';

const screens = [
  {
    slug: 'text-field-auto-focus',
    name: 'Text field focus on open',
    about: 'A field that should hold the caret when the screen opens',
  },
  {
    slug: 'list-item-row-height',
    name: 'Row wrapping',
    about: 'A long subtitle: the item against a React Native Text',
  },
  {
    slug: 'context-menu-in-list',
    name: 'Long press in a list',
    about: 'ContextMenu over ListItem rows in a FlatList, no app styling',
  },
  {
    slug: 'context-menu-in-form',
    name: 'Long press in a Form',
    about: 'The same rows as cells of a Form.Section',
  },
  {
    slug: 'header-controls',
    name: 'Controls in the header',
    about: 'IconButton and Menu as header buttons, beside a Pressable',
  },
  {
    slug: 'header-menu',
    name: 'One Menu in a pushed header',
    about: 'Nothing else nitro-ui on the screen',
  },
  {
    slug: 'body-menu',
    name: 'One Menu in a pushed body',
    about: 'The same Menu, below the header',
  },
  {
    slug: 'frozen',
    name: 'A screen behind another',
    about: 'Push a screen, come back: does the first screen still draw?',
  },
  {
    slug: 'multi-line-editor',
    name: 'Multi-line field in a fixed box',
    about: 'TextField multiline against RN TextInput, both flex: 1',
  },
];

export default function ReproIndex() {
  return (
    <DevOnly>
      <FlatList
        data={screens}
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
