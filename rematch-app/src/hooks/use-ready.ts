import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { Fix } from '@/tracking/engine';
import * as gps from '@/tracking/gps';

/** Whether we may use location, and where you are. Watches only while this screen is showing and it's `wanted`. */
export function useReady(wanted = true) {
  const [access, setAccess] = useState<gps.Access | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [showing, setShowing] = useState(false);

  const check = useCallback(() => void gps.access().then(setAccess, () => setAccess('off')), []);

  useFocusEffect(
    useCallback(() => {
      check();
      setShowing(true);
      const back = AppState.addEventListener('change', (state) => {
        setShowing(state === 'active');
        if (state === 'active') check(); // they may be back from Settings
      });
      return () => {
        back.remove();
        setShowing(false);
      };
    }, [check])
  );

  useEffect(() => {
    if (access !== 'ok' || !showing || !wanted) return;
    let stop: (() => void) | null = null;
    let left = false;
    gps.watch(setFix, check).then((s) => (left ? s() : (stop = s)), check);
    return () => {
      left = true;
      stop?.();
    };
  }, [access, showing, wanted, check]);

  return { access, fix, turnOn: () => void gps.ask().then(setAccess, check) };
}
