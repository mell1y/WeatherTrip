import { useSyncExternalStore } from 'react';
import { mockAttractions } from '../mock/attractions';
import type { Attraction } from '../types';

let list: Attraction[] = mockAttractions;
const listeners = new Set<() => void>();

export const getAttractionsList = () => list;

export function setAttractionsList(next: Attraction[]) {
  list = next;
  listeners.forEach((l) => l());
}

// Use in a component; re-renders when the list changes
export function useAttractions(): Attraction[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => list
  );
}