import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { styles } from './theme';

/**
 * The repro screens exist to show a control's behaviour on its own, so they are
 * development builds only: a release build of the example app shows the app.
 */
export function DevOnly({ children }: { children: ReactNode }) {
  if (!__DEV__) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Development builds only</Text>
      </View>
    );
  }
  return <>{children}</>;
}

export function ReproNote({ children }: { children: ReactNode }) {
  return <Text style={styles.reproNote}>{children}</Text>;
}
