// app/(tabs)/settings.tsx
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { usePreferences } from '../../contexts/PreferencesContext';
import type { Interest, Setting } from '../../types';

const ALL_INTERESTS: Interest[] = ['shopping', 'beach', 'culture', 'nature'];

export default function SettingsScreen() {
  const { setting, interests, setSetting, toggleInterest, isLoading } =
    usePreferences();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Setting</Text>
      <View style={styles.row}>
        {(['outdoor', 'indoor'] as Setting[]).map((option) => (
          <Pressable
            key={option}
            onPress={() => setSetting(option)}
            style={[
              styles.optionButton,
              setting === option && styles.optionButtonSelected,
            ]}
          >
            <Text
              style={[
                styles.optionText,
                setting === option && styles.optionTextSelected,
              ]}
            >
              {option === 'outdoor' ? 'Outdoor' : 'Indoor'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Interests</Text>
      {ALL_INTERESTS.map((interest) => (
        <View key={interest} style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            {interest.charAt(0).toUpperCase() + interest.slice(1)}
          </Text>
          <Switch
            value={interests.includes(interest)}
            onValueChange={() => toggleInterest(interest)}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '600', marginTop: 8 },
  row: { flexDirection: 'row', gap: 8 },
  optionButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  optionButtonSelected: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  optionText: { color: '#333' },
  optionTextSelected: { color: '#fff', fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 15 },
});