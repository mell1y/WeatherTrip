export type Point = { latitude: number; longitude: number };

export const DISTRICTS: { name: string; center: Point }[] = [
  { name: 'Johor Bahru', center: { latitude: 1.4927, longitude: 103.7414 } },
  { name: 'Batu Pahat', center: { latitude: 1.8548, longitude: 102.9325 } },
  { name: 'Muar', center: { latitude: 2.0442, longitude: 102.5689 } },
  { name: 'Segamat', center: { latitude: 2.5148, longitude: 102.8158 } },
  { name: 'Kluang', center: { latitude: 2.0251, longitude: 103.3328 } },
  { name: 'Kota Tinggi', center: { latitude: 1.7381, longitude: 103.8997 } },
  { name: 'Mersing', center: { latitude: 2.4312, longitude: 103.8405 } },
  { name: 'Pontian', center: { latitude: 1.4869, longitude: 103.3893 } },
];

// Haversine distance in km
export function distanceKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}