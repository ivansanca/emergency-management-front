import { DEFAULT_PAGE_SIZE, pageIndexOf, pageParams, pageSizeOf } from './pages';

describe('pages', () => {
  it('read the page of the address, counted from 1, and nothing else', () => {
    expect(pageIndexOf('3')).toBe(2);
    expect(pageIndexOf(undefined)).toBe(0);
    expect(pageIndexOf('0')).toBe(0);
    expect(pageIndexOf('2.5')).toBe(0);
    expect(pageIndexOf('dos')).toBe(0);
  });

  it('take only the sizes offered', () => {
    expect(pageSizeOf('50')).toBe(50);
    expect(pageSizeOf('37')).toBe(DEFAULT_PAGE_SIZE);
    expect(pageSizeOf(undefined)).toBe(DEFAULT_PAGE_SIZE);
  });

  it('leave the first page and the usual size out of the address', () => {
    expect(pageParams(0, DEFAULT_PAGE_SIZE)).toEqual({ page: null, size: null });
    expect(pageParams(2, 100)).toEqual({ page: '3', size: '100' });
  });
});
