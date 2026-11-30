import {
  Platform,
  PlatformColor,
  StyleSheet,
  type ColorValue,
} from 'react-native';

/**
 * The colours the platform already has, so light and dark appearance and a user's
 * Material You palette come through without an app palette of its own. Only React
 * Native views take these: a nitro-ui control draws its own platform colours.
 */
function semantic(iosName: string, androidAttr: string): ColorValue {
  return PlatformColor(Platform.OS === 'ios' ? iosName : androidAttr);
}

export const colors = {
  background: semantic('systemBackground', '?attr/colorSurface'),
  surface: semantic(
    'secondarySystemBackground',
    '?attr/colorSurfaceContainerHigh'
  ),
  text: semantic('label', '?attr/colorOnSurface'),
  secondaryText: semantic('secondaryLabel', '?attr/colorOnSurfaceVariant'),
} as const;

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: { paddingHorizontal: 16, paddingVertical: 6 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  sheetBody: { paddingTop: 8, paddingBottom: 24 },
  sheetField: { paddingHorizontal: 16, paddingBottom: 12 },
  editor: { flex: 1, paddingHorizontal: 16, paddingBottom: 16 },
  empty: { padding: 32, gap: 6, alignItems: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  emptyBody: { fontSize: 15, textAlign: 'center' },
});
