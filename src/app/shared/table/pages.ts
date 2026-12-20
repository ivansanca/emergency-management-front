/** The page sizes of the lists; the core serves up to 100 incidents a page. */
export const PAGE_SIZES: readonly number[] = [20, 50, 100];
export const DEFAULT_PAGE_SIZE = 20;

/** The page of the address, counted from 1 as the operator reads it, counted from 0. */
export function pageIndexOf(param: string | undefined): number {
  const page = Number(param);
  return Number.isInteger(page) && page > 1 ? page - 1 : 0;
}

/** The size of the address, if it is one of the sizes offered. */
export function pageSizeOf(param: string | undefined): number {
  const size = Number(param);
  return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
}

/** The query parameters of a page, left out when they are the first page or the usual size. */
export function pageParams(pageIndex: number, pageSize: number): Record<string, string | null> {
  return {
    page: pageIndex > 0 ? String(pageIndex + 1) : null,
    size: pageSize !== DEFAULT_PAGE_SIZE ? String(pageSize) : null,
  };
}
