import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

const count = new Intl.NumberFormat('es-ES');

/** The texts of the Material paginator, which come in English. */
@Injectable()
export class SpanishPaginatorIntl extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Por página:';
  override firstPageLabel = 'Primera página';
  override previousPageLabel = 'Página anterior';
  override nextPageLabel = 'Página siguiente';
  override lastPageLabel = 'Última página';

  /** «21–40 de 345». */
  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    if (length === 0) {
      return '0 de 0';
    }
    const first = Math.min(page * pageSize, length);
    const last = Math.min(first + pageSize, length);
    return `${count.format(first + 1)}–${count.format(last)} de ${count.format(length)}`;
  };
}

/** For the providers of a screen with a paginator. */
export const SPANISH_PAGINATOR = { provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl };
