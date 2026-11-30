// components/JohorMap.tsx
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Attraction } from '../types';

// Approximate bounding box of Johor. Calibrate against your map image:
// place two known spots (e.g. Johor Bahru, Mersing) and nudge these four values.
const BOUNDS = { minLat: 1.2, maxLat: 2.8, minLng: 102.5, maxLng: 104.4 };

function toPercent(lat: number, lng: number) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100;
  return { x, y };
}

interface JohorMapProps {
  attractions: Attraction[];
}

export function JohorMap({ attractions }: JohorMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = attractions.find((a) => a.id === selectedId);

  return (
    <View className="mb-3">
      {/* Replace this View's background with your Johor map <Image> (absolute, resizeMode="contain"). */}
      <View className="h-48 overflow-hidden rounded-xl border border-line bg-sky-100 dark:border-line-dark dark:bg-slate-800">
        {attractions.map((a) => {
          const { x, y } = toPercent(a.latitude, a.longitude);
          const active = a.id === selectedId;
          return (
            <Pressable
              key={a.id}
              onPress={() => setSelectedId(active ? null : a.id)}
              hitSlop={8}
              accessibilityLabel={a.name}
              style={{
                position: 'absolute',
                left: `${x}%` as const,
                top: `${y}%` as const,
                marginLeft: -7,
                marginTop: -7,
              }}
            >
              <View
                className={`h-3.5 w-3.5 rounded-full border-2 border-white ${
                  active ? 'bg-red-500' : 'bg-brand'
                }`}
              />
            </Pressable>
          );
        })}
      </View>
      <Text className="mt-1 text-xs text-muted dark:text-muted-dark">
        {selected ? selected.name : 'Tap a pin to see the place'}
      </Text>
    </View>
  );
}