import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, Text } from 'react-native';
import { PlaceStatus, STATUS_LABEL, useSaved } from '../contexts/SavedContext';
import type { Attraction } from '../types';

const OPTIONS: { status: PlaceStatus; icon: keyof typeof Ionicons.glyphMap }[] = [
  { status: 'will_go', icon: 'flag-outline' },
  { status: 'in_progress', icon: 'time-outline' },
  { status: 'visited', icon: 'checkmark-done-outline' },
  { status: 'blacklisted', icon: 'ban-outline' },
];

interface Props {
  attraction: Attraction | null;
  onClose: () => void;
}

export function CategoryPicker({ attraction, onClose }: Props) {
  const { getMark, setStatus } = useSaved();
  const current = attraction ? getMark(attraction.id).status : undefined;

  const choose = (s: PlaceStatus | null) => {
    if (attraction) setStatus(attraction.id, s);
    onClose();
  };

  return (
    <Modal visible={!!attraction} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 justify-end bg-black/60">
        <Pressable onPress={() => {}} className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark">
          <Text className="font-serif text-lg text-ink dark:text-ink-dark" numberOfLines={1}>
            {attraction?.name}
          </Text>
          <Text className="mb-3 mt-0.5 text-xs text-muted dark:text-muted-dark">
            Choose a category
          </Text>

          {OPTIONS.map(({ status, icon }) => {
            const active = current === status;
            const danger = status === 'blacklisted';
            return (
              <Pressable
                key={status}
                onPress={() => choose(active ? null : status)}
                className={`mb-2 flex-row items-center gap-3 rounded-lg px-3 py-3 ${
                  active ? (danger ? 'bg-red-500' : 'bg-brand') : 'bg-screen dark:bg-screen-dark'
                }`}
              >
                <Ionicons
                  name={icon}
                  size={20}
                  color={active ? '#fff' : danger ? '#ef4444' : '#D97706'}
                />
                <Text
                  className={`flex-1 ${
                    active ? 'text-white' : danger ? 'text-red-500' : 'text-ink dark:text-ink-dark'
                  }`}
                >
                  {danger ? 'Blacklist (hide this place)' : STATUS_LABEL[status]}
                </Text>
                {active && <Ionicons name="checkmark" size={18} color="#fff" />}
              </Pressable>
            );
          })}

          {current && (
            <Pressable onPress={() => choose(null)} className="items-center py-2">
              <Text className="text-muted dark:text-muted-dark">Remove category</Text>
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}