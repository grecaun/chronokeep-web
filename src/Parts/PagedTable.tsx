import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Chevron } from './Pagination';
import { PAGE_SIZE, pageCount, rowsOnPage } from '../helpers/paging';

/** The arrows that change a table's page from its title (see TableTitle), and which page it's on. */
export interface Pager {
    page: number
    pageCount: number
    previous: ReactNode
    next: ReactNode
}

/**
 * Shows a results table PAGE_SIZE rows at a time, or all of them. `children` draws the table for the rows on the
 * page, with the arrows for its title when it has more than one page. Under the table are the same arrows with the
 * page, and under those a button to show every row or go back to pages. A new search or sort (`resetKey`) goes
 * back to the first page; a live refresh keeps the page, unless the rows no longer reach it.
 *
 * Changing the page goes to the top of the table, like turning to the start of a new page, when its top is above
 * the screen (the arrows under it were used). Showing every row or going back to pages keeps the row at the top of
 * the screen where it is, so the table grows or shrinks below it; if that row is no longer shown (it was on a later
 * page), it goes to the top of the table instead.
 */
function PagedTable<T>(props: { rows: T[], resetKey: string, label: string, children: (rows: T[], pager: Pager | null) => ReactNode }) {
    const { rows, resetKey, label, children } = props;
    const [all, setAll] = useState(false);
    const [page, setPage] = useState(1);
    const holder = useRef<HTMLDivElement>(null);
    // Set when the page changes, to go to the top of the table once it's drawn.
    const toTop = useRef(false);
    // Set when showing every row or going back to pages: the row at the top of the screen and where it was.
    const keep = useRef<{ row: Element, top: number } | null>(null);
    useEffect(() => { setPage(1); }, [resetKey]);
    useLayoutEffect(() => {
        const kept = keep.current;
        keep.current = null;
        // Straight there each time: Bootstrap makes scrolling smooth, which would show the rows sliding past.
        if (kept !== null && kept.row.isConnected) {
            window.scrollBy({ top: kept.row.getBoundingClientRect().top - kept.top, behavior: 'instant' });
            return;
        }
        if (!toTop.current && kept === null) {
            return;
        }
        toTop.current = false;
        if (holder.current !== null && holder.current.getBoundingClientRect().top < 0) {
            holder.current.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
    });
    const pages = pageCount(rows.length, all);
    const current = Math.min(page, pages);
    const shown = rowsOnPage(rows, current, all);
    const arrow = (where: 'top' | 'bottom', direction: 'previous' | 'next') => {
        const name = `${where}-${direction}`;
        const back = direction === 'previous';
        return (
            <button
                type="button"
                className="page-arrow"
                data-paging={name}
                aria-label={`${back ? 'Previous' : 'Next'} page of ${label}`}
                title={back ? 'Previous page' : 'Next page'}
                disabled={back ? current <= 1 : current >= pages}
                onClick={() => {
                    toTop.current = true;
                    setPage(back ? current - 1 : current + 1);
                }}
                >
                <Chevron direction={back ? 'left' : 'right'} />
            </button>
        );
    };
    const pager = pages > 1 ? { page: current, pageCount: pages, previous: arrow('top', 'previous'), next: arrow('top', 'next') } : null;
    return (
        <div ref={holder}>
            {children(shown, pager)}
            { rows.length > PAGE_SIZE &&
                <div className="results-paging">
                    { pager !== null &&
                        <div className="results-paging-pages">
                            {arrow('bottom', 'previous')}
                            <span className="results-paging-page">Page {current} of {pages}</span>
                            {arrow('bottom', 'next')}
                        </div>
                    }
                    <button
                        type="button"
                        className="results-paging-toggle"
                        data-paging="toggle"
                        onClick={() => {
                            // The first results row showing at the top of the screen.
                            const row = Array.from(document.querySelectorAll('tbody tr')).find(r => r.getBoundingClientRect().bottom > 0);
                            keep.current = row === undefined ? null : { row, top: row.getBoundingClientRect().top };
                            toTop.current = row === undefined;
                            setAll(!all);
                            setPage(1);
                        }}
                        >
                        {all ? `Show ${PAGE_SIZE} at a time` : 'Show all results'}
                    </button>
                </div>
            }
        </div>
    );
}

export default PagedTable;
