/** How many rows a results table shows on each page, until it's set to show them all. */
export const PAGE_SIZE = 25;

/** How many pages a table with `count` rows has, showing every row on one page when `all` is set. */
export function pageCount(count: number, all: boolean): number {
    return all || count <= PAGE_SIZE ? 1 : Math.ceil(count / PAGE_SIZE);
}

/** The rows on `page` (from 1) of a table, every row when `all` is set. */
export function rowsOnPage<T>(rows: T[], page: number, all: boolean): T[] {
    return all ? rows : rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
}
