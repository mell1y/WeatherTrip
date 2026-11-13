// components/AttractionCard.tsx
import { Text, View } from 'react-native';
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
    <View className="mb-2 rounded-lg border border-neutral-200 bg-yellow-200 p-3">
      <Text className="text-base font-semibold" numberOfLines={1}>
        {attraction.name}
      </Text>
      <Text
        className="mt-0.5 text-[13px] capitalize text-neutral-500"
        numberOfLines={1}
      >
        {attraction.interest} · {attraction.setting}
      </Text>
      <View className="mt-2 flex-row justify-between">
        <Text className="text-xs text-neutral-600">
          {formatHours(attraction.opensAt, attraction.closesAt)}
        </Text>
        <Text className="text-xs text-neutral-600">
          {formatPrice(attraction.priceMYR)}
        </Text>
      </View>
    </View>
  );
}