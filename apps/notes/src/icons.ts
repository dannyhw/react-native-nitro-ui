import type { AndroidIconProp } from 'react-native-nitro-ui';

/**
 * One glyph name, both platforms' artwork: an SF Symbol on iOS and this app's own
 * vector drawable on Android. Each control takes only the one its platform draws.
 */
export const icons = {
  add: { ios: 'plus', android: require('../assets/icons/add.xml') },
  folder: { ios: 'folder', android: require('../assets/icons/folder.xml') },
  compose: {
    ios: 'square.and.pencil',
    android: require('../assets/icons/compose.xml'),
  },
  pin: { ios: 'pin', android: require('../assets/icons/pin.xml') },
  unpin: { ios: 'pin.slash', android: require('../assets/icons/pin.xml') },
  move: {
    ios: 'arrow.right.to.line',
    android: require('../assets/icons/move.xml'),
  },
  trash: { ios: 'trash', android: require('../assets/icons/trash.xml') },
  share: {
    ios: 'square.and.arrow.up',
    android: require('../assets/icons/share.xml'),
  },
  more: { ios: 'ellipsis', android: require('../assets/icons/more.xml') },
  sort: {
    ios: 'line.3.horizontal.decrease',
    android: require('../assets/icons/sort.xml'),
  },
  flask: { ios: 'testtube.2', android: require('../assets/icons/flask.xml') },
  rename: { ios: 'pencil', android: require('../assets/icons/compose.xml') },
} as const satisfies Record<string, { ios: string; android: AndroidIconProp }>;

export type IconName = keyof typeof icons;
