import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { styles, useColors } from './theme';

/**
 * The repro screens exist to show a control's behaviour on its own, so they are
 * development builds only: a release build of the example app shows the app.
 */
export function DevOnly({ children }: { children: ReactNode }) {
  const colors = useColors();
  if (!__DEV__) {
    return (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: colors.text }]}>
          Development builds only
        </Text>
      </View>
    );
  }
  return <>{children}</>;
}

export function ReproNote({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text style={[styles.reproNote, { color: colors.text }]}>{children}</Text>
  );
}
