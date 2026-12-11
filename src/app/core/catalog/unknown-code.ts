/** Generic text that replaces a code without a name: the console never shows codes. */
export const UNKNOWN_TYPE = 'Tipo desconocido';

const warned = new Set<string>();

/**
 * Warns in the browser console, once per code, that a code has no name: the
 * catalog of the graph, or the fixed texts of the console, lack an entry.
 */
export function warnUnknownCode(kind: string, code: string | null | undefined): void {
  const key = `${kind}:${code}`;
  if (warned.has(key)) {
    return;
  }
  warned.add(key);
  console.warn(`No name for ${kind} code "${code}"; showing a generic text instead.`);
}

/** Forgets the codes already warned about, so each test starts clean. */
export function resetUnknownCodeWarnings(): void {
  warned.clear();
}
