// Keep saves created before the name change on the same browser origin.
export function readWithLegacyKey(key: string): string | null {
  const current = localStorage.getItem(key);
  if (current !== null) return current;
  const legacy = localStorage.getItem(key.replace(/^regalia-/, 'enthrone-'));
  if (legacy !== null) localStorage.setItem(key, legacy);
  return legacy;
}
