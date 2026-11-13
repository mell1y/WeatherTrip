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
    <View className="mb-2 rounded-lg border border-line bg-surface p-3 dark:border-line-dark dark:bg-surface-dark">
      <Text className="text-base font-semibold text-ink dark:text-ink-dark" numberOfLines={1}>
        {attraction.name}
      </Text>
      <Text className="mt-0.5 text-[13px] capitalize text-muted dark:text-muted-dark" numberOfLines={1}>
        {attraction.interest} · {attraction.setting}
      </Text>
      <View className="mt-2 flex-row justify-between">
        <Text className="text-xs text-muted dark:text-muted-dark">
          {formatHours(attraction.opensAt, attraction.closesAt)}
        </Text>
        <Text className="text-xs text-muted dark:text-muted-dark">
          {formatPrice(attraction.priceMYR)}
      </Text>
  </View>
</View>
  );
}