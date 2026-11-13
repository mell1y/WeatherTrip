// app/(tabs)/saved.tsx
import { View, Text, FlatList, StyleSheet } from 'react-native';
import { mockAttractions } from '../../mock/attractions';
import { AttractionCard } from '../../components/AttractionCard';

// Placeholder: replace with the real saved-items store once C provides it
const PLACEHOLDER_SAVED = mockAttractions.slice(0, 1);

export default function SavedScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Saved</Text>
      <Text style={styles.note}>
        Placeholder — this list is not yet persisted.
      </Text>
      <FlatList
        data={PLACEHOLDER_SAVED}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AttractionCard attraction={item} />}
        ListEmptyComponent={
          <Text style={styles.empty}>Nothing saved yet.</Text>
        }
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  heading: { fontSize: 22, fontWeight: '700', marginBottom: 4 },
  note: { fontSize: 13, color: '#999', marginBottom: 16, fontStyle: 'italic' },
  list: { paddingBottom: 24 },
  empty: { textAlign: 'center', color: '#888', marginTop: 24 },
});