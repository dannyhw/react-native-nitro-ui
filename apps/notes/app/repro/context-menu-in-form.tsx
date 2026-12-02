import {
  ContextMenu,
  Form,
  ListItem,
  type MenuGroup,
} from 'react-native-nitro-ui';

import { DevOnly } from '../../src/dev-only';

const group: MenuGroup = {
  actions: [{ id: 'rename', title: 'Rename' }],
  sections: [
    {
      id: 'danger',
      items: [{ id: 'delete', title: 'Delete', destructive: true }],
    },
  ],
};

/**
 * The folders screen's rows: the same item inside a `Form.Section`, where the
 * cell is a `Form.Row`. A long press should open the menu; a tap should press the
 * cell.
 */
export default function ContextMenuInFormRepro() {
  return (
    <DevOnly>
      <Form style={{ flex: 1 }}>
        <Form.Section title="Folders" footer="Long press a row.">
          {Array.from({ length: 8 }, (_, index) => index).map((index) => (
            <ContextMenu
              key={index}
              group={group}
              title={`Folder ${index + 1}`}
            >
              <ListItem
                title={`Folder ${index + 1}`}
                value={String(index)}
                accessory="disclosure"
              />
            </ContextMenu>
          ))}
        </Form.Section>
      </Form>
    </DevOnly>
  );
}
