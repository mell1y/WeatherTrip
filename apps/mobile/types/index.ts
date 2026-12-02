export type Setting = 'outdoor' | 'indoor';
export type Interest = 'shopping' | 'beach' | 'culture' | 'nature';

export interface Attraction {
  id: string;
  name: string;
  interest: Interest;
  setting: Setting;               // verified by hand; scoring depends on it
  latitude: number;
  longitude: number;
  priceMYR: number;               // plain number, formatted only in the UI
  opensAt: string;                // "09:00"
  closesAt: string;               // "18:00"
  timezone: 'Asia/Kuala_Lumpur';  // explicit, never the device's
}

export interface HourlyForecast {
  time: string;                   // ISO 8601 with offset, e.g. 2026-11-14T13:00+08:00
  rainProbability: number;        // 0-100
  temperatureC: number;
  windKph: number;
}

export interface Preferences {
    setting: Setting;
    interests: Interest[];
}

export interface PlanItem {
  attractionId: string;
  hour: number; // 0-23, Kuala Lumpur time
}

export interface Attraction {
  id: string;
  name: string;
  interest: Interest;
  setting: Setting;
  latitude: number;
  longitude: number;
  priceMYR: number;
  opensAt: string;
  closesAt: string;
  timezone: 'Asia/Kuala_Lumpur';
  description?: string;
  address?: string;
  categoryLabel?: string;
}