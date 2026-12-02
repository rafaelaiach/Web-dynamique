// StatusSteps: the listing lifecycle (Draft, Active, Under offer, Sold/Rented) as four steps.

import { StyleSheet, Text, View } from 'react-native';
import { colors, font, spacing } from '../theme';

/**
 * The listing lifecycle as a row of steps: Draft, Active, Under offer, Sold (or Rented).
 * Steps already reached are black, the current one is underlined, the next ones are grey.
 */
export default function StatusSteps({ status, listingType }) {
  const last = listingType === 'rent' ? 'rented' : 'sold';
  const steps = [['draft', 'Draft'], ['active', 'Active'], ['under_offer', 'Under offer'], [last, last === 'sold' ? 'Sold' : 'Rented']];
  const current = Math.max(0, steps.findIndex(([value]) => value === status));
  return (
    <View style={styles.row} accessibilityLabel={`Status: step ${current + 1} of 4, ${steps[current][1]}`}>
      {steps.map(([value, label], i) => (
        <View key={value} style={styles.step}>
          <View style={styles.track}>
            <View style={[styles.line, i === 0 && styles.hidden, i <= current && styles.lineDone]} />
            <View style={[styles.dot, i <= current && styles.dotDone]} />
            <View style={[styles.line, i === steps.length - 1 && styles.hidden, i < current && styles.lineDone]} />
          </View>
          <Text style={[styles.label, i <= current && styles.labelDone, i === current && styles.labelCurrent]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: spacing.xs },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 1, backgroundColor: colors.faint },
  lineDone: { backgroundColor: colors.line },
  hidden: { opacity: 0 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.muted, backgroundColor: colors.background },
  dotDone: { backgroundColor: colors.text, borderColor: colors.text },
  label: { fontSize: font.small, color: colors.muted },
  labelDone: { color: colors.text },
  labelCurrent: { textDecorationLine: 'underline' },
});
