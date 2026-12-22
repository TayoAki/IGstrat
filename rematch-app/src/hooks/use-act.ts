import { useRef, useState } from 'react';

/** Runs one thing at a time, and keeps what went wrong to show beside the button. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const going = useRef(false);
  const act = (work: () => Promise<unknown>) => async () => {
    if (going.current) return;
    going.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      going.current = false;
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, act };
}
