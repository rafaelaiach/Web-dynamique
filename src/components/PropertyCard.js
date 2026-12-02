// PropertyCard: one property in a list (compact row, or large photo for Browse).

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { mainPhoto } from '../assets/photos';
import { capitalise, colors, font, formatPrice, spacing, statusLabel } from '../theme';
import PropertyPhoto from './PropertyPhoto';

/**
 * One property in a list. `extra` is an optional last line (e.g. "2 pending offers").
 * large = big photo on top with the text under it (Browse "Large photos" view);
 * otherwise a compact row with a small photo on the left.
 */
export default function PropertyCard({ property, onPress, extra, large }) {
  const p = property;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [large ? styles.large : styles.card, pressed && { opacity: 0.5 }]}>
      <PropertyPhoto photo={mainPhoto(p.image)} style={large ? styles.largeImage : styles.image} />
      <View style={styles.body}>
        {large ? (
          <View style={styles.titleRow}>
            <Text style={styles.largeTitle}>{p.title}</Text>
            <Text style={styles.largeTitle}>{formatPrice(p.price, p.listing_type)}</Text>
          </View>
        ) : (
          <>
            <Text style={styles.title}>{p.title}</Text>
            <Text style={styles.text}>{formatPrice(p.price, p.listing_type)}</Text>
          </>
        )}
        <Text style={styles.muted}>
          {capitalise(p.property_type)}, {p.bedrooms} bed, {p.city} · {statusLabel(p.status)}
        </Text>
        {extra ? <Text style={styles.muted}>{extra}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.faint },
  image: { width: 88, height: 72 },
  large: { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: colors.faint },
  largeImage: { width: '100%', height: 190 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  largeTitle: { fontSize: font.body + 2, color: colors.text },
  body: { flex: 1, gap: 2 },
  title: { fontSize: font.body, color: colors.text },
  text: { fontSize: font.body, color: colors.text },
  muted: { fontSize: font.small, color: colors.muted },
});
