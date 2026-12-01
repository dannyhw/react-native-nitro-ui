import type { AndroidIconProp } from 'react-native-nitro-ui';

/**
 * One glyph name, both platforms' artwork: an SF Symbol on iOS and the Material
 * Symbols drawable on Android, the two platform icon sets. Each control takes
 * only the one its platform draws.
 */
export const icons = {
  add: { ios: 'plus', android: require('@expo/material-symbols/add.xml') },
  folder: {
    ios: 'folder',
    android: require('@expo/material-symbols/folder.xml'),
  },
  compose: {
    ios: 'square.and.pencil',
    android: require('@expo/material-symbols/edit.xml'),
  },
  pin: { ios: 'pin', android: require('@expo/material-symbols/keep.xml') },
  unpin: {
    ios: 'pin.slash',
    android: require('@expo/material-symbols/keep_off.xml'),
  },
  move: {
    ios: 'arrow.right.to.line',
    android: require('@expo/material-symbols/drive_file_move.xml'),
  },
  trash: {
    ios: 'trash',
    android: require('@expo/material-symbols/delete.xml'),
  },
  share: {
    ios: 'square.and.arrow.up',
    android: require('@expo/material-symbols/share.xml'),
  },
  more: {
    ios: 'ellipsis',
    android: require('@expo/material-symbols/more_vert.xml'),
  },
  sort: {
    ios: 'line.3.horizontal.decrease',
    android: require('@expo/material-symbols/sort.xml'),
  },
  flask: {
    ios: 'testtube.2',
    android: require('@expo/material-symbols/science.xml'),
  },
  rename: {
    ios: 'pencil',
    android: require('@expo/material-symbols/edit_note.xml'),
  },
} as const satisfies Record<string, { ios: string; android: AndroidIconProp }>;

export type IconName = keyof typeof icons;
