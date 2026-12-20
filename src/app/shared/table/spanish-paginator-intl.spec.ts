import { SpanishPaginatorIntl } from './spanish-paginator-intl';

describe('SpanishPaginatorIntl', () => {
  const intl = new SpanishPaginatorIntl();

  it('says which rows are shown out of how many', () => {
    expect(intl.getRangeLabel(0, 20, 345)).toBe('1–20 de 345');
    expect(intl.getRangeLabel(17, 20, 345)).toBe('341–345 de 345');
    expect(intl.getRangeLabel(0, 20, 0)).toBe('0 de 0');
    expect(intl.itemsPerPageLabel).toBe('Por página:');
  });
});
