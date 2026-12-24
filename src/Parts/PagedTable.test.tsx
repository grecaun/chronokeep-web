import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PagedTable from './PagedTable'
import TableTitle from './TableTitle'
import { PAGE_SIZE, pageCount, rowsOnPage } from '../helpers/paging'

const numbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

// A titled table of numbered rows, as a results table draws them.
function Table(props: { count: number, resetKey?: string, showTitle?: boolean }) {
    return (
        <PagedTable rows={numbers(props.count)} resetKey={props.resetKey ?? ''} label="5K results">
            {(rows, pager) =>
                <table>
                    <thead>
                        <TableTitle title="5K" showTitle={props.showTitle ?? true} colSpan={1} pager={pager} />
                    </thead>
                    <tbody>{rows.map(row => <tr key={row}><td>{`Row ${row}`}</td></tr>)}</tbody>
                </table>
            }
        </PagedTable>
    )
}

const shownRows = () => screen.getAllByRole('row').map(row => row.textContent).filter(text => text?.startsWith('Row '))
const arrows = (name: 'Previous' | 'Next') => screen.queryAllByRole('button', { name: `${name} page of 5K results` })

afterEach(() => {
    vi.restoreAllMocks()
})

describe('paging', () => {
    it('counts pages of PAGE_SIZE rows, or one page for all of them', () => {
        expect(PAGE_SIZE).toBe(25)
        expect(pageCount(0, false)).toBe(1)
        expect(pageCount(25, false)).toBe(1)
        expect(pageCount(26, false)).toBe(2)
        expect(pageCount(60, false)).toBe(3)
        expect(pageCount(60, true)).toBe(1)
    })

    it('picks the rows on a page', () => {
        expect(rowsOnPage(numbers(60), 3, false)).toEqual(numbers(60).slice(50))
        expect(rowsOnPage(numbers(60), 3, true)).toHaveLength(60)
    })
})

describe('PagedTable', () => {
    it('shows every row with no paging for a short table', () => {
        render(<Table count={25} />)
        expect(shownRows()).toHaveLength(25)
        expect(arrows('Next')).toHaveLength(0)
        expect(screen.queryByText(/Show all/)).toBeNull()
    })

    it('shows 25 rows at first, with arrows in the title and under the table', () => {
        render(<Table count={60} />)
        expect(shownRows()).toHaveLength(25)
        expect(arrows('Next')).toHaveLength(2)
        // only under the table
        expect(screen.getAllByText('Page 1 of 3')).toHaveLength(1)
        expect(screen.getByRole('button', { name: 'Show all results' })).toBeInTheDocument()
    })

    it('turns pages from the top or the bottom', async () => {
        render(<Table count={60} />)
        expect(arrows('Previous')[0]).toBeDisabled()
        await userEvent.click(arrows('Next')[0])
        expect(shownRows()[0]).toBe('Row 26')
        await userEvent.click(arrows('Next')[1])
        expect(shownRows()[0]).toBe('Row 51')
        expect(shownRows()).toHaveLength(10)
        expect(arrows('Next')[0]).toBeDisabled()
        await userEvent.click(arrows('Previous')[1])
        expect(shownRows()[0]).toBe('Row 26')
    })

    it('gives a table without a title a row for its arrows', () => {
        render(<Table count={60} showTitle={false} />)
        expect(screen.queryByText('5K')).toBeNull()
        expect(arrows('Next')).toHaveLength(2)
    })

    it('shows every row, then goes back to pages', async () => {
        render(<Table count={60} />)
        await userEvent.click(screen.getByRole('button', { name: 'Show all results' }))
        expect(shownRows()).toHaveLength(60)
        expect(arrows('Next')).toHaveLength(0)
        await userEvent.click(screen.getByRole('button', { name: 'Show 25 at a time' }))
        expect(shownRows()).toHaveLength(25)
        expect(shownRows()[0]).toBe('Row 1')
    })

    it('goes back to the first page for a new search, but not for a live refresh', async () => {
        const { rerender } = render(<Table count={60} resetKey="" />)
        await userEvent.click(arrows('Next')[0])
        rerender(<Table count={61} resetKey="" />)
        expect(shownRows()[0]).toBe('Row 26')
        rerender(<Table count={61} resetKey="ann" />)
        expect(shownRows()[0]).toBe('Row 1')
    })

    it('stays on a page that still exists when rows go away', async () => {
        const { rerender } = render(<Table count={60} />)
        await userEvent.click(arrows('Next')[1])
        await userEvent.click(arrows('Next')[1])
        rerender(<Table count={40} />)
        expect(shownRows()[0]).toBe('Row 26')
    })

    it('goes to the top of the table for a new page when its top is above the screen', () => {
        render(<Table count={60} />)
        const scrollIntoView = vi.fn()
        HTMLElement.prototype.scrollIntoView = scrollIntoView
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: -800 } as DOMRect)

        fireEvent.click(arrows('Next')[1])

        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
    })

    it('leaves the page where it is for a new page when the top of the table is on screen', () => {
        render(<Table count={60} />)
        const scrollIntoView = vi.fn()
        HTMLElement.prototype.scrollIntoView = scrollIntoView
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 120 } as DOMRect)

        fireEvent.click(arrows('Next')[0])

        expect(scrollIntoView).not.toHaveBeenCalled()
    })

    it('keeps the row at the top of the screen where it was when showing every row', () => {
        render(<Table count={60} />)
        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
        // Row 3 is the first one showing, at 40; once every row shows it's drawn at 90.
        const row3 = screen.getByText('Row 3').closest('tr')!
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            const index = Number(this.textContent?.replace('Row ', ''))
            return { top: index === 3 ? (scrollBy.mock.calls.length === 0 && screen.queryByText('Row 60') === null ? 40 : 90) : 0, bottom: index >= 3 ? 100 : -1 } as DOMRect
        })

        fireEvent.click(screen.getByRole('button', { name: 'Show all results' }))

        expect(row3.isConnected).toBe(true)
        expect(scrollBy).toHaveBeenCalledWith({ top: 50, behavior: 'instant' })
    })

    it('goes to the top of the table when the row at the top of the screen goes away', () => {
        render(<Table count={60} />)
        fireEvent.click(screen.getByRole('button', { name: 'Show all results' }))
        const scrollIntoView = vi.fn()
        HTMLElement.prototype.scrollIntoView = scrollIntoView
        // Row 40 is the first one showing, and it isn't on the first page.
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            const index = Number(this.textContent?.replace('Row ', ''))
            return { top: -2000, bottom: index >= 40 ? 100 : -1 } as DOMRect
        })

        fireEvent.click(screen.getByRole('button', { name: 'Show 25 at a time' }))

        expect(screen.queryByText('Row 40')).toBeNull()
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
    })
})
