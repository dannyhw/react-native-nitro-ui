import {
  Platform,
  PlatformColor,
  StyleSheet,
  useColorScheme,
  type ColorValue,
} from 'react-native';

/**
 * The colours the app paints its own React Native views with. A nitro-ui control
 * draws its own platform colours, so it never sees these.
 */
/** UIKit's semantic colours: they follow the appearance without an app choice. */
const iosColors = {
  background: PlatformColor('systemBackground'),
  text: PlatformColor('label'),
  secondaryText: PlatformColor('secondaryLabel'),
} satisfies Record<string, ColorValue>;

/**
 * The Material 3 baseline palette as hexes. The app's generated Android theme is
 * an AppCompat one, which defines no `colorSurface`-style attribute, and
 * react-native-screens resolves a screen background with no activity theme at
 * all, so a theme attribute there fails to resolve rather than falling back.
 */
const lightColors = {
  background: '#FEF7FF',
  text: '#1D1B20',
  secondaryText: '#49454F',
} satisfies Record<string, ColorValue>;

const darkColors = {
  background: '#141218',
  text: '#E6E1E5',
  secondaryText: '#CAC4D0',
} satisfies Record<string, ColorValue>;

export type AppColors = Record<keyof typeof lightColors, ColorValue>;

/** The palette that matches the current appearance. */
export function useColors(): AppColors {
  const scheme = useColorScheme();
  if (Platform.OS === 'ios') return iosColors;
  return scheme === 'dark' ? darkColors : lightColors;
}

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
