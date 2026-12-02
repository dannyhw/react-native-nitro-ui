import { Stack } from 'expo-router';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NotesProvider } from '../src/store';
import { useColors } from '../src/theme';

export default function RootLayout() {
  const scheme = useColorScheme();
  const colors = useColors();
  // The dark navigation theme, not the light one with a dark background patched
  // in: the app bar and its labels are drawn from `card`, `text` and `border`.
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, background: colors.background },
  };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <NotesProvider>
          <StatusBar style="auto" />
          <Stack
            screenOptions={{
              // A large title that collapses on scroll is the iOS convention;
              // Android keeps its own Material app bar.
              headerLargeTitle: Platform.OS === 'ios',
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Screen name="index" options={{ title: 'Notes' }} />
            {/* A large title insets only the list, so the fixed search row above it
                would sit under the bar and the status bar. */}
            <Stack.Screen
              name="notes/[folderId]"
              options={{ title: '', headerLargeTitle: false }}
            />
            <Stack.Screen
              name="editor/[noteId]"
              options={{ headerLargeTitle: false }}
            />
            <Stack.Screen
              name="repro/index"
              options={{ title: 'Repros', headerLargeTitle: false }}
            />
          </Stack>
        </NotesProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
