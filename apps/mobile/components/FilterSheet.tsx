import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { Interest, Setting } from '../types';

export type Filters = {
  setting: 'all' | Setting;
  price: 'all' | 'free' | 'paid';
  category: 'all' | Interest;
};

export const DEFAULT_FILTERS: Filters = { setting: 'all', price: 'all', category: 'all' };

export const countActive = (f: Filters) =>
  (f.setting !== 'all' ? 1 : 0) + (f.price !== 'all' ? 1 : 0) + (f.category !== 'all' ? 1 : 0);

const SETTINGS = [
  { value: 'all', label: 'All' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'indoor', label: 'Indoor' },
] as const;
const PRICES = [
  { value: 'all', label: 'All' },
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
] as const;
const CATEGORIES = [
  { value: 'all', label: 'All' },
  { value: 'nature', label: 'Nature' },
  { value: 'beach', label: 'Beach' },
  { value: 'culture', label: 'Culture' },
  { value: 'shopping', label: 'Shopping' },
] as const;

function Group<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View className="mb-5">
      <Text className="mb-2 font-serif text-base text-ink dark:text-ink-dark">{title}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((o) => {
          const active = value === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              className={`rounded-full px-4 py-2 ${
                active ? 'bg-brand' : 'bg-screen dark:bg-screen-dark'
              }`}
            >
              <Text className={active ? 'text-white' : 'text-muted dark:text-muted-dark'}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface Props {
  visible: boolean;
  applied: Filters;
  countFor: (f: Filters) => number;
  onApply: (f: Filters) => void;
  onClose: () => void;
}

export function FilterSheet({ visible, applied, countFor, onApply, onClose }: Props) {
  const [draft, setDraft] = useState<Filters>(applied);

  // Start from the applied filters every time the sheet opens
  useEffect(() => {
    if (visible) setDraft(applied);
  }, [visible, applied]);

  const n = countFor(draft);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 justify-end bg-black/60">
        <Pressable
          onPress={() => {}}
          style={{ maxHeight: '85%' }}
          className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark"
        >
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="font-serif text-xl text-ink dark:text-ink-dark">Filters</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color="#9ca3af" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Group
              title="Type"
              options={SETTINGS}
              value={draft.setting}
              onChange={(setting) => setDraft((d) => ({ ...d, setting }))}
            />
            <Group
              title="Price"
              options={PRICES}
              value={draft.price}
              onChange={(price) => setDraft((d) => ({ ...d, price }))}
            />
            <Group
              title="Category"
              options={CATEGORIES}
              value={draft.category}
              onChange={(category) => setDraft((d) => ({ ...d, category }))}
            />
          </ScrollView>

          <View className="mt-2 flex-row gap-3">
            <Pressable
              onPress={() => setDraft(DEFAULT_FILTERS)}
              className="flex-1 items-center rounded-lg border border-brand px-4 py-3"
            >
              <Text className="text-brand">Reset</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onApply(draft);
                onClose();
              }}
              className="flex-[2] items-center rounded-lg bg-brand px-4 py-3"
            >
              <Text className="text-white">
                Show {n} place{n === 1 ? '' : 's'}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}