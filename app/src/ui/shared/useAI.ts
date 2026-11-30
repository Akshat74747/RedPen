import { useSyncExternalStore } from 'react';
import { getAILog, isForceCloud, subscribeAI } from '../../ai/hybrid';

let snapshot = { n: 0 };
subscribeAI(() => {
  snapshot = { n: snapshot.n + 1 };
});

/** Re-render on any AI log / force-cloud change. */
export function useAIState() {
  useSyncExternalStore(
    (cb) => subscribeAI(cb),
    () => snapshot,
  );
  const log = getAILog();
  return { last: log[log.length - 1], forceCloud: isForceCloud(), log };
}
