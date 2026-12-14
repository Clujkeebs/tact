/**
 * One writer at a time per account, in this process.
 *
 * Runs, memory, setups and saved skills are each one JSON document per account
 * in the key/value cache, and that cache has no compare-and-set. Two calls
 * that read a document, change it and write it back at the same moment keep
 * only one of the two changes: a run can be counted twice, or a finished mark
 * can be lost. Calls for the same account are therefore queued here.
 *
 * This is exact inside one server process. Two processes can still interleave,
 * because the store offers nothing to lock on; what is written stays one whole
 * valid document either way.
 */

/** A call that has waited this long goes ahead anyway, so one stuck store call cannot block an account for good. */
const MAX_WAIT_MS = 15_000;

const queues = new Map<string, Promise<void>>();

function atMost(wait: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
    void wait.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Run `work` once every earlier call for the same account has finished. Not re-entrant: never call it from inside `work` for the same account. */
export async function withAccountLock<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const previous = queues.get(userId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const mine = new Promise<void>((resolve) => {
    release = resolve;
  });
  // The queue's tail never rejects: it is only ever resolved from the finally below.
  const tail = previous.then(() => mine);
  queues.set(userId, tail);
  await atMost(previous, MAX_WAIT_MS);
  try {
    return await work();
  } finally {
    release();
    if (queues.get(userId) === tail) queues.delete(userId);
  }
}
