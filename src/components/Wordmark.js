// Wordmark: the logo with "City Estate" written in an elegant serif, a fine rule and the tagline.
// Used on the loading screen and on the login (home) screen.

import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';

// A serif every phone already has: Didot on iPhone, the system serif on Android, Georgia on the web.
const SERIF = Platform.select({ ios: 'Didot', android: 'serif', default: 'Georgia, "Times New Roman", serif' });

export default function Wordmark({ logoSize = 72, tagline = true }) {
  return (
    <View style={styles.wrap}>
      <Image source={require('../../assets/logo.png')} style={{ width: logoSize, height: logoSize }}
        accessibilityLabel="City Estate logo" />
      <Text style={styles.name} accessibilityRole="header">City Estate</Text>
      {tagline ? (
        <>
          <View style={styles.rule} />
          <Text style={styles.tagline}>BUY · SELL · RENT</Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  name: { fontFamily: SERIF, fontSize: 38, letterSpacing: 1, color: colors.text, marginTop: spacing.xs },
  rule: { width: 36, height: 1, backgroundColor: colors.text },
  tagline: { fontSize: 11, letterSpacing: 4, color: colors.muted },
});
