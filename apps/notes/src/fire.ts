/**
 * A screen never waits for a write: the list changes at once and SQLite follows.
 * A write that fails is worth knowing about, and must not become an unhandled
 * rejection, so every call that is not awaited goes through here.
 */
export function fire(operation: Promise<unknown>): void {
  operation.catch((error: unknown) => {
    console.warn('notes: the change could not be saved', error);
  });
}
