import { Ionicons } from '@expo/vector-icons';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { PlaceStatus, RATEABLE_STATUS, STATUS_LABEL, useSaved } from '../contexts/SavedContext';
import type { Attraction } from '../types';
import type { Point } from '../utils/geo';
import { openStatus } from '../utils/picks';
import { JohorMap } from './JohorMap';
import { StarRating } from './StarRating';

interface Props {
  attraction: Attraction | null;
  km: number | null;
  user: Point | null;
  onClose: () => void;
}

const STATUSES: PlaceStatus[] = ['will_go', 'in_progress', 'visited', 'blacklisted'];

export function AttractionDetailModal({ attraction: a, km, user, onClose }: Props) {
  const { isSaved, toggleSaved, getMark, setStatus, setRating } = useSaved();
  const mark = a ? getMark(a.id) : {};

  return (
    <Modal visible={!!a} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 justify-end bg-black/60">
        {a && (
          // Inner Pressable swallows taps so only the backdrop closes the popup
          <Pressable
            onPress={() => {}}
            style={{ maxHeight: '88%' }}
            className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark"
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <View className="flex-row items-start justify-between">
                <Text className="mr-2 flex-1 font-serif text-xl text-ink dark:text-ink-dark">
                  {a.name}
                </Text>
                <Pressable onPress={() => toggleSaved(a.id)} hitSlop={10}>
                  <Ionicons
                    name={isSaved(a.id) ? 'bookmark' : 'bookmark-outline'}
                    size={24}
                    color="#D97706"
                  />
                </Pressable>
                <Pressable onPress={onClose} hitSlop={10} className="ml-3">
                  <Ionicons name="close" size={24} color="#9ca3af" />
                </Pressable>
              </View>

              <View className="mt-2 flex-row flex-wrap gap-1.5">
                {[a.categoryLabel ?? a.interest, a.setting, a.priceMYR === 0 ? 'Free' : `RM ${a.priceMYR}`].map(
                  (t) => (
                    <View key={t} className="rounded-full bg-screen px-2.5 py-0.5 dark:bg-screen-dark">
                      <Text className="text-xs text-ink dark:text-ink-dark">{t}</Text>
                    </View>
                  )
                )}
              </View>

              <Text className="mt-3 text-ink dark:text-ink-dark">
                {a.description ?? `A ${a.setting} ${a.categoryLabel ?? a.interest} attraction in Johor.`}
              </Text>

              <View className="mt-3 gap-1">
                <Text className="text-muted dark:text-muted-dark">
                  Hours: {a.opensAt}–{a.closesAt} · {openStatus(a)}
                </Text>
                {a.address ? (
                  <Text className="text-muted dark:text-muted-dark">Address: {a.address}</Text>
                ) : null}
                {km !== null && (
                  <Text className="text-muted dark:text-muted-dark">{km.toFixed(1)} km from you</Text>
                )}
              </View>

              {/* My list: status + rating */}
              <Text className="mb-1.5 mt-4 text-xs text-muted dark:text-muted-dark">My list</Text>
              <View className="flex-row flex-wrap gap-2">
                {STATUSES.map((s) => {
                  const active = mark.status === s;
                  const danger = s === 'blacklisted';
                  return (
                    <Pressable
                      key={s}
                      onPress={() => setStatus(a.id, active ? null : s)}
                      className={`rounded-full px-3 py-1.5 ${
                        active
                          ? danger
                            ? 'bg-red-500'
                            : 'bg-brand'
                          : 'bg-screen dark:bg-screen-dark'
                      }`}
                    >
                      <Text
                        className={
                          active ? 'text-white' : danger ? 'text-red-500' : 'text-muted dark:text-muted-dark'
                        }
                      >
                        {STATUS_LABEL[s]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {mark.status === RATEABLE_STATUS && (
                <View className="mt-3 flex-row items-center gap-2">
                  <Text className="text-muted dark:text-muted-dark">Your rating</Text>
                  <StarRating value={mark.rating ?? 0} onChange={(n) => setRating(a.id, n)} size={26} />
                </View>
              )}

              <Text className="mb-1 mt-4 text-xs text-muted dark:text-muted-dark">
                Location{user ? ' (blue dot = you)' : ''}
              </Text>
              <JohorMap attractions={[a]} selectedId={a.id} user={user} height={200} />

              <Pressable
                onPress={() =>
                  Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${a.latitude},${a.longitude}`
                  )
                }
                className="my-4 items-center rounded-lg bg-brand px-4 py-2.5"
              >
                <Text className="text-white">Open in Maps</Text>
              </Pressable>
            </ScrollView>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}