import { FlatList } from 'react-native';
import { ContextMenu, ListItem, type MenuGroup } from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';

const group: MenuGroup = {
  actions: [{ id: 'pin', title: 'Pin' }],
  sections: [
    {
      id: 'danger',
      items: [{ id: 'delete', title: 'Delete', destructive: true }],
    },
  ],
};

/**
 * The notes list's rows, with no app styling at all: a `ContextMenu` over a
 * `ListItem`, in a `FlatList`. A long press should open the menu on the row that
 * was held, and a tap should still open the row.
 */
export default function ContextMenuInListRepro() {
  return (
    <DevOnly>
      <FlatList
        data={Array.from({ length: 24 }, (_, index) => index)}
        keyExtractor={(item) => String(item)}
        renderItem={({ item }) => (
          <ContextMenu group={group} title={`Row ${item + 1}`}>
            <ListItem title={`Row ${item + 1}`} subtitle="Hold this row" />
          </ContextMenu>
        )}
      />
    </DevOnly>
  );
}
