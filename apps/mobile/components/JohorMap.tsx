import { View } from 'react-native';
import type { Attraction } from '../types';
import type { Point } from '../utils/geo';

// Approximate bounding box of Johor. Calibrate against your map image.
const BOUNDS = { minLat: 1.2, maxLat: 2.8, minLng: 102.5, maxLng: 104.4 };

const clamp = (n: number) => Math.min(100, Math.max(0, n));

function toPercent(lat: number, lng: number) {
  return {
    x: clamp(((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100),
    y: clamp(((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100),
  };
}

interface JohorMapProps {
  attractions: Attraction[];
  selectedId?: string | null;
  user?: Point | null;
  height?: number;
}

export function JohorMap({ attractions, selectedId = null, user = null, height = 192 }: JohorMapProps) {
  return (
    <View
      style={{ height }}
      className="overflow-hidden rounded-xl border border-line bg-sky-100 dark:border-line-dark dark:bg-slate-800"
    >
      {/* Replace this View's background with your Johor map <Image> (absolute, resizeMode="contain"). */}
      {attractions.map((a) => {
        const { x, y } = toPercent(a.latitude, a.longitude);
        const active = a.id === selectedId;
        const size = active ? 18 : 12;
        return (
          <View
            key={a.id}
            style={{
              position: 'absolute',
              left: `${x}%` as const,
              top: `${y}%` as const,
              width: size,
              height: size,
              marginLeft: -size / 2,
              marginTop: -size / 2,
            }}
            className={`rounded-full border-2 border-white ${active ? 'bg-red-500' : 'bg-brand'}`}
          />
        );
      })}
      {user && (
        <View
          style={{
            position: 'absolute',
            left: `${toPercent(user.latitude, user.longitude).x}%` as const,
            top: `${toPercent(user.latitude, user.longitude).y}%` as const,
            width: 14,
            height: 14,
            marginLeft: -7,
            marginTop: -7,
          }}
          className="rounded-full border-2 border-white bg-blue-500"
        />
      )}
    </View>
  );
}