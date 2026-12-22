import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { ApiError } from './client';

// Phones don't tell the query library when the app comes back, so we do.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      gcTime: Infinity,
      // Only the connection is worth trying again. "We can't find that race" won't change.
      retry: (tries, e) => tries < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
      networkMode: 'always',
    },
    mutations: { networkMode: 'always' },
  },
});
