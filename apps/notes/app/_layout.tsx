import { Stack } from 'expo-router';
import { DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NotesProvider } from '../src/store';
import { colors } from '../src/theme';

export default function RootLayout() {
  const scheme = useColorScheme();
  const theme =
    scheme === 'dark'
      ? {
          ...DefaultTheme,
          colors: { ...DefaultTheme.colors, background: colors.background },
        }
      : DefaultTheme;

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
              // A screen whose rows are native controls does not come back from
              // being frozen while it is in the background: it returns blank.
              freezeOnBlur: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          >
            <Stack.Screen name="index" options={{ title: 'Notes' }} />
            <Stack.Screen name="notes/[folderId]" options={{ title: '' }} />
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
