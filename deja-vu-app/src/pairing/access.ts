// Notify Daily before a Keychain mutation, including when a withdrawal fails.
const listeners = new Set<() => void>();
let revision = 0;
let writing = 0;
let failed = false;
function changed() {
  revision++;
  listeners.forEach((fn) => fn());
}
export const accessRevision = () => revision;
export const accessBlocked = () => writing > 0 || failed;
export function subscribeAccess(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export async function changeAccess(write: () => Promise<void>) {
  writing++;
  changed();
  try {
    await write();
    failed = false;
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    writing--;
    changed();
  }
}
