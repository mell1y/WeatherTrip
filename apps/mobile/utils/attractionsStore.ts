import { useSyncExternalStore } from 'react';
import { mockAttractions } from '../mock/attractions';
import type { Attraction } from '../types';

type State = { list: Attraction[]; ready: boolean };

let state: State = { list: mockAttractions, ready: false };
const listeners = new Set<() => void>();

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const getAttractionsList = () => state.list;

export function setAttractionsList(list: Attraction[]) {
  emit({ list, ready: true });
}

// Use when we give up waiting and fall back to the mock list
export function markAttractionsReady() {
  if (!state.ready) emit({ ...state, ready: true });
}

export function useAttractions(): Attraction[] {
  return useSyncExternalStore(subscribe, () => state.list);
}

export function useAttractionsReady(): boolean {
  return useSyncExternalStore(subscribe, () => state.ready);
}