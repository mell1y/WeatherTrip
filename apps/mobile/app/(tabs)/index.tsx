// app/(tabs)/index.tsx
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { usePreferences } from '../../contexts/PreferencesContext';
import { mockAttractions } from '../../mock/attractions';
import { AttractionCard } from '../../components/AttractionCard';
import type { Attraction } from '../../types';

export default function HomeScreen() {
  const { setting, interests } = usePreferences();

  const visible: Attraction[] = mockAttractions.filter(
    (a) => a.setting === setting && interests.includes(a.interest)
  );

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Your Johor picks</Text>
      <Text style={styles.subheading}>
        {visible.length} match{visible.length === 1 ? 'es' : ''} your current
        preferences
      </Text>
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AttractionCard attraction={item} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            No matches yet. Adjust your filters in Settings.
          </Text>
        }
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  heading: { fontSize: 22, fontWeight: '700', marginBottom: 4 },
  subheading: { fontSize: 14, color: '#666', marginBottom: 16 },
  list: { paddingBottom: 24 },
  empty: { textAlign: 'center', color: '#888', marginTop: 24 },
});