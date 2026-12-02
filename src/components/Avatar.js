// Avatar: round profile photo read from the database, or the person's initials.

import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

/** Round profile photo (read from the database), or the person's initials if they have none. */
export default function Avatar({ name, uri, size = 40 }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={[styles.base, shape]} accessibilityLabel={`Photo of ${name}`} />;
  const initials = (name || '?').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  return (
    <View style={[styles.base, shape]}>
      <Text style={{ fontSize: size * 0.38, color: colors.text }}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
