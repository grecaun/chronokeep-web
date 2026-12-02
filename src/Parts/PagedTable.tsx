import { MouseEvent, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Chevron } from './Pagination';
import { PAGE_SIZE, pageCount, rowsOnPage } from './paging';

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
 * page, and under those a button to show every row or go back to pages. A new search or sort (`resetKey`) goes back to the first page;
 * a live refresh keeps the page, unless the rows no longer reach it.
 *
 * Changing the page or how many rows show makes the table taller or shorter, so the page is scrolled to keep the
 * button that was clicked where it was on screen, rather than letting the table move away from it.
 */
function PagedTable<T>(props: { rows: T[], resetKey: string, label: string, children: (rows: T[], pager: Pager | null) => ReactNode }) {
    const { rows, resetKey, label, children } = props;
    const [all, setAll] = useState(false);
    const [page, setPage] = useState(1);
    const holder = useRef<HTMLDivElement>(null);
    // The button clicked and where it was, to put it back after the table changes.
    const anchor = useRef<{ name: string, top: number } | null>(null);
    useEffect(() => { setPage(1); }, [resetKey]);
    useLayoutEffect(() => {
        const clicked = anchor.current;
        if (clicked === null) {
            return;
        }
        anchor.current = null;
        const button = holder.current?.querySelector(`[data-paging="${clicked.name}"]`);
        if (button) {
            // Straight there: Bootstrap makes scrolling smooth, which would show the table moving away and back.
            window.scrollBy({ top: button.getBoundingClientRect().top - clicked.top, behavior: 'instant' });
        }
    });
    const pages = pageCount(rows.length, all);
    const current = Math.min(page, pages);
    const shown = rowsOnPage(rows, current, all);
    const keepInPlace = (name: string, change: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
        anchor.current = { name, top: e.currentTarget.getBoundingClientRect().top };
        change();
    };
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
                onClick={keepInPlace(name, () => { setPage(back ? current - 1 : current + 1); })}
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
                        onClick={keepInPlace('toggle', () => {
                            setAll(!all);
                            setPage(1);
                        })}
                        >
                        {all ? `Show ${PAGE_SIZE} at a time` : `Show all ${rows.length}`}
                    </button>
                </div>
            }
        </div>
    );
}

export default PagedTable;
