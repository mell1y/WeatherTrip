// app/(tabs)/explore.tsx
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { usePreferences } from '../../contexts/PreferencesContext';
import { mockAttractions } from '../../mock/attractions';
import type { Attraction } from '../../types';

export default function ExploreScreen() {
  const { setting, interests } = usePreferences();

  const visible: Attraction[] = mockAttractions.filter(
    (a) => a.setting === setting && interests.includes(a.interest)
  );

  // Shown on screen so you can see exactly what is driving the filter.
  const activeFilters = `setting=${setting}, interests=${
    interests.length ? interests.join('+') : '(none)'
  }`;

  return (
    <View style={styles.container}>
      <Text style={styles.summary}>
        {visible.length} attraction{visible.length === 1 ? '' : 's'} match
      </Text>
      <Text style={styles.filters}>{activeFilters}</Text>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>
              {item.interest} · {item.setting}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Nothing matches. In Settings, try switching Setting, or enable the
            interest this attraction has.
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  summary: { fontSize: 14, color: '#555' },
  filters: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
    marginBottom: 12,
    fontVariant: ['tabular-nums'],
  },
  card: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#eee',
    marginBottom: 8,
  },
  name: { fontSize: 16, fontWeight: '600' },
  meta: {
    fontSize: 13,
    color: '#888',
    marginTop: 2,
    textTransform: 'capitalize',
  },
  empty: { textAlign: 'center', color: '#888', marginTop: 24, paddingHorizontal: 24 },
});