import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createApiClient } from '@weathertrip/api-client';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

const configured =
  !!url && !!key && !url.includes('your-project-ref') && key !== 'your_supabase_anon_key';

// null when not configured, so the app stays on mock data
export const supabase = configured
  ? createApiClient(url!, key!, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;