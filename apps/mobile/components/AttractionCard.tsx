export {};// components/AttractionCard.tsx
import { View, Text, StyleSheet } from 'react-native';
import type { Attraction } from '../types';

interface AttractionCardProps {
  attraction: Attraction;
}

function formatHours(opensAt: string, closesAt: string): string {
  return `${opensAt} – ${closesAt}`;
}

function formatPrice(priceMYR: number): string {
  return priceMYR === 0 ? 'Free' : `RM ${priceMYR}`;
}

export function AttractionCard({ attraction }: AttractionCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.name} numberOfLines={1}>
        {attraction.name}
      </Text>
      <Text style={styles.meta} numberOfLines={1}>
        {attraction.interest} · {attraction.setting}
      </Text>
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {formatHours(attraction.opensAt, attraction.closesAt)}
        </Text>
        <Text style={styles.footerText}>{formatPrice(attraction.priceMYR)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#eee',
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  name: { fontSize: 16, fontWeight: '600' },
  meta: {
    fontSize: 13,
    color: '#888',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  footerText: { fontSize: 12, color: '#555' },
});