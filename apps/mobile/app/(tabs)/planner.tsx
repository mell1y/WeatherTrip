// app/(tabs)/planner.tsx
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { AttractionCard } from '../../components/AttractionCard';
import { mockAttractions } from '../../mock/attractions';

// Placeholder: replace with mock/itinerary.ts once C defines the itinerary shape
const PLACEHOLDER_PLAN = mockAttractions;

export default function PlannerScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Planner</Text>
      <Text style={styles.note}>
        Placeholder — scheduling and time-of-day scoring come later.
      </Text>
      <FlatList
        data={PLACEHOLDER_PLAN}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <AttractionCard attraction={item} />}
        ListEmptyComponent={
          <Text style={styles.empty}>No attractions in the plan yet.</Text>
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