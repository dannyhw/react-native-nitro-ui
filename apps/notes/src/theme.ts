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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    // The development client's floating tools button sits over the app bar's
    // right end, so in development the header's own buttons step aside for it.
    paddingEnd: __DEV__ ? 60 : 0,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  sheetBody: { paddingTop: 12, paddingBottom: 28, gap: 4 },
  sheetTitle: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    fontSize: 17,
    fontWeight: '600',
  },
  sheetField: { paddingHorizontal: 16, paddingBottom: 14 },
  sheetActions: { paddingHorizontal: 16, paddingTop: 4 },
  rowLabel: { flex: 1, fontSize: 16 },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  editorWrap: { flex: 1 },
  editor: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  meta: { paddingHorizontal: 16, paddingBottom: 16, fontSize: 13 },
  empty: { padding: 32, gap: 6, alignItems: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  emptyBody: { fontSize: 15, textAlign: 'center' },
  reproBody: { padding: 16, gap: 12 },
  reproNote: { fontSize: 14, lineHeight: 20 },
});
