/**
 * A random UUID (version 4) for what the console creates, such as a report:
 * sending it again with the same id does not register it twice.
 * crypto.randomUUID only exists in secure contexts (HTTPS or localhost), and
 * the console may be served over plain HTTP inside the 112 network, so
 * without it the UUID is built from crypto.getRandomValues, which exists in
 * every context.
 */
export function newId(cryptoSource: Crypto = globalThis.crypto): string {
  if (typeof cryptoSource.randomUUID === 'function') {
    return cryptoSource.randomUUID();
  }
  const bytes = cryptoSource.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
