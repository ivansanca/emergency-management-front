import { newId } from './new-id';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  it('gives a different UUID each time', () => {
    const first = newId();

    expect(first).toMatch(UUID_V4);
    expect(newId()).not.toBe(first);
  });

  it('builds a version 4 UUID where randomUUID does not exist (plain HTTP)', () => {
    const insecure = {
      getRandomValues: <T extends ArrayBufferView>(array: T) => {
        new Uint8Array(array.buffer).fill(0xff);
        return array;
      },
    } as unknown as Crypto;

    expect(newId(insecure)).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });
});
