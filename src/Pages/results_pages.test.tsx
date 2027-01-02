import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useNavigate } from 'react-router-dom'
import { makeTimeResult } from '../test/helpers'
import { makeEvent, makeResultsResponse, makeYear, pickYear, renderAt, routeFetch, tableRows, TestErrorBoundary, yearOptions } from '../test/pages'
import Results from './Results'
import Status from './Status'
import Awards from './Awards'
import TeamResults from './TeamResults'
import PNTF from './PNTF'
import YTP from './YTP'
import { EventYear, TimeResult } from '../Interfaces/types'
import { installMockEventSource, MockEventSource } from '../test/eventSource'
import { LiveProvider } from '../Parts/LiveStatus'

afterEach(() => {
    vi.useRealTimers()
})

function renderResults(response: unknown, url = '/results/test-race') {
    const fetch = routeFetch({ '/results': response })
    const { unmount } = renderAt(url, '/results/:slug/:year?', <Results />)
    return Object.assign(fetch, { unmount })
}

// Two finishers where clock and chip order disagree.
function clockVsChip(): TimeResult[] {
    return [
        makeTimeResult({ bib: '1', first: 'Ann', last: 'Clock', seconds: 100, chip_seconds: 99, ranking: 1, gender_ranking: 1, age_ranking: 1 }),
        makeTimeResult({ bib: '2', first: 'Bea', last: 'Chip', seconds: 105, chip_seconds: 90, ranking: 2, gender_ranking: 2, age_ranking: 2 }),
    ]
}

function placesByName() {
    return tableRows(screen.getByRole('table')).map(row => `${row[1]} ${row[2]}`)
}

describe('live updates', () => {
    // The results API sends one set of results, then a newer set once a second runner is read.
    // The first runner is on the course with a read a minute ago ('live'), has finished
    // ('finished'), or is on the course but was last read seven hours ago ('old').
    function liveResults(race: 'live' | 'finished' | 'old', failRefresh = false) {
        let calls = 0
        const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString()
        // Ann's read doesn't change between fetches
        const annRead = minutesAgo(race === 'old' ? 7 * 60 : 1)
        const fetch = routeFetch({
            '/results': () => {
                calls++
                if (failRefresh && calls > 1) {
                    return new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 })
                }
                const runners = [makeTimeResult({
                    person_id: '1', bib: '1', first: 'Ann', last: 'Early', ranking: 1, seconds: 100, chip_seconds: 100,
                    finish: race === 'finished',
                    local_time: annRead,
                })]
                if (calls > 1) {
                    runners.push(makeTimeResult({ person_id: '2', bib: '2', first: 'Bea', last: 'Late', ranking: 2, seconds: 200, chip_seconds: 200, finish: false, local_time: minutesAgo(0) }))
                }
                return new Response(JSON.stringify(makeResultsResponse({ '5K': runners })), { status: 200 })
            },
        })
        return fetch
    }

    function names() {
        return tableRows(screen.getByRole('table')).map(row => row[2])
    }

    it('fetches the results again when the API says they changed, keeping the page as it was', async () => {
        installMockEventSource()
        const fetch = liveResults('live')
        renderAt('/results/test-race/2020', '/results/:slug/:year?', <Results />)

        await screen.findByText('Test Race Results')
        expect(names()).toEqual(['Ann Early'])
        // the page starts watching in an effect once it has drawn
        await waitFor(() => { expect(MockEventSource.open()).toHaveLength(1) })
        expect(new URL(MockEventSource.open()[0].url).searchParams.get('year')).toBe('2020')

        // a search the viewer typed should survive the refresh
        await userEvent.type(screen.getByPlaceholderText('Search'), 'a')
        MockEventSource.open()[0].emit('results')

        await waitFor(() => { expect(names()).toEqual(['Ann Early', 'Bea Late']) })
        expect(fetch).toHaveBeenCalledTimes(2)
        expect(screen.getByPlaceholderText('Search')).toHaveValue('a')
        expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    })

    it('tints only the results that changed in a live refresh', async () => {
        installMockEventSource()
        liveResults('live')
        renderAt('/results/test-race', '/results/:slug/:year?', <Results />)
        await screen.findByText('Test Race Results')
        const tinted = () => screen.getAllByRole('row').filter(row => row.classList.contains('result-new')).map(row => within(row).getAllByRole('cell')[2].textContent)

        // nothing is tinted on the first load
        expect(tinted()).toEqual([])

        // the page starts watching in an effect once it has drawn
        await waitFor(() => { expect(MockEventSource.open()).toHaveLength(1) })
        MockEventSource.open()[0].emit('results')

        await waitFor(() => { expect(names()).toEqual(['Ann Early', 'Bea Late']) })
        expect(tinted()).toEqual(['Bea Late'])
    })

    // Clearing results in Chronokeep and sending them again empties the page for a while.
    it('keeps watching when the results are cleared and sent again', async () => {
        installMockEventSource()
        const read = new Date().toISOString()
        const ann = (finish: boolean) => makeTimeResult({ bib: '1', first: 'Ann', last: 'Early', finish, local_time: read })
        const bea = makeTimeResult({ person_id: '2', bib: '2', first: 'Bea', last: 'Late', ranking: 2, finish: false, local_time: read })
        // the first ones sent again can all be people who've finished
        const sent: TimeResult[][] = [[ann(false)], [], [ann(true)], [ann(true), bea]]
        let calls = 0
        routeFetch({ '/results': () => {
            const results = sent[Math.min(calls++, sent.length - 1)]
            return new Response(JSON.stringify(makeResultsResponse(results.length > 0 ? { '5K': results } : {})), { status: 200 })
        } })
        renderAt('/results/test-race', '/results/:slug/:year?', <Results />)
        await screen.findByText('Ann Early')
        await waitFor(() => { expect(MockEventSource.open()).toHaveLength(1) })

        MockEventSource.open()[0].emit('results')
        await waitFor(() => { expect(screen.queryByText('Ann Early')).not.toBeInTheDocument() })
        expect(MockEventSource.open()).toHaveLength(1)
        MockEventSource.open()[0].emit('results')
        await screen.findByText('Ann Early')
        expect(MockEventSource.open()).toHaveLength(1)
        MockEventSource.open()[0].emit('results')

        await screen.findByText('Bea Late')
        expect(MockEventSource.instances).toHaveLength(1)
    })

    it.each([[0, 1, 1], [-1, 1, 0], [-1, 2, 1], [1, 1, 0]])('watches without any results on race day (%i days from today, for %i)', async (from, days, streams) => {
        installMockEventSource()
        const date = new Date()
        date.setDate(date.getDate() + from)
        date.setHours(12, 30, 0, 0)
        const year = makeYear({ date_time: date.toISOString(), days_allowed: days })
        renderResults(makeResultsResponse({}, { event_year: year, years: [year] }), '/results/test-race/2020')

        await screen.findByText('Test Race Results')
        await act(async () => {})
        expect(MockEventSource.open()).toHaveLength(streams)
    })

    it("doesn't watch once everyone has finished", async () => {
        installMockEventSource()
        liveResults('finished')
        renderAt('/results/test-race', '/results/:slug/:year?', <Results />)

        await screen.findByText('Test Race Results')
        expect(MockEventSource.instances).toHaveLength(0)
    })

    it('shows the live badge while watching', async () => {
        installMockEventSource()
        liveResults('live')
        renderAt('/results/test-race', '/results/:slug/:year?', <LiveProvider><Results /></LiveProvider>)

        await screen.findByText('Test Race Results')
        // the badge turns on in an effect once the page has drawn
        expect(await screen.findByText('Results update automatically')).toBeInTheDocument()
    })

    it('lists the latest results from the live badge, newest first', async () => {
        installMockEventSource()
        liveResults('live')
        renderAt('/results/test-race', '/results/:slug/:year?', <LiveProvider><Results /></LiveProvider>)
        await screen.findByText('Test Race Results')

        fireEvent.click(await screen.findByRole('button', { name: /Live/ }))
        const latest = () => within(screen.getByRole('list', { name: 'Latest results' })).getAllByRole('link').map(link => link.textContent)
        expect(latest()).toEqual(['Ann Early'])
        expect(within(screen.getByRole('list', { name: 'Latest results' })).getByText('1m ago')).toBeInTheDocument()

        // a runner read since joins the top of the list
        MockEventSource.open()[0].emit('results')
        await waitFor(() => { expect(latest()).toEqual(['Bea Late', 'Ann Early']) })
        expect(within(screen.getByRole('list', { name: 'Latest results' })).getByRole('link', { name: 'Bea Late' }).getAttribute('href')).toMatch(/^\/results\/test-race\/.+\/2$/)
    })

    it("doesn't show the live badge without a recent read", async () => {
        installMockEventSource()
        liveResults('old')
        renderAt('/results/test-race', '/results/:slug/:year?', <LiveProvider><Results /></LiveProvider>)

        await screen.findByText('Test Race Results')
        // let the effect that would turn the badge on run before checking it stayed off
        await act(async () => {})
        expect(screen.queryByText('Results update automatically')).not.toBeInTheDocument()
    })

    it("doesn't watch when the latest read is over six hours old", async () => {
        installMockEventSource()
        liveResults('old')
        renderAt('/results/test-race', '/results/:slug/:year?', <Results />)

        await screen.findByText('Test Race Results')
        expect(MockEventSource.instances).toHaveLength(0)
    })

    it('keeps the results on screen when a refresh fails', async () => {
        installMockEventSource()
        const fetch = liveResults('live', true)
        renderAt('/results/test-race', '/results/:slug/:year?', <Results />)

        await screen.findByText('Test Race Results')
        // the page starts watching in an effect once it has drawn
        await waitFor(() => { expect(MockEventSource.open()).toHaveLength(1) })
        MockEventSource.open()[0].emit('results')

        await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2) })
        expect(names()).toEqual(['Ann Early'])
        expect(screen.queryByText('Server Error')).not.toBeInTheDocument()
    })
})

describe('Results page', () => {
    it('shows the event header and results ranked by clock time', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }))

        expect(await screen.findByText('Test Race Results')).toBeInTheDocument()
        expect(screen.getByText('June 1, 2020')).toBeInTheDocument()
        expect(placesByName()).toEqual(['1 Ann Clock', '2 Bea Chip'])
        expect(screen.getByText('*Results are ranked based upon the Clock Time and not the Chip Time.')).toBeInTheDocument()
        // the title is set in an effect once the page has drawn
        await waitFor(() => { expect(document.title).toBe('Chronokeep - Test Race Results') })
        // person links include the year
        expect(screen.getByRole('link', { name: 'Ann Clock' })).toHaveAttribute('href', '/results/test-race/2020/1')
    })

    it('re-ranks by chip time when the box is checked', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }))

        await userEvent.click(await screen.findByLabelText('Rank by Chip Time'))

        expect(placesByName()).toEqual(['1 Bea Chip', '2 Ann Clock'])
        expect(screen.getByText('*Results are ranked based upon the Chip Time and not the Clock Time.')).toBeInTheDocument()
    })

    it('offers clock ranking for chip-ranked events', async () => {
        const results = clockVsChip()
        results[0].ranking = 2
        results[1].ranking = 1
        renderResults(makeResultsResponse({ '5K': results }, { event_year: makeYear({ ranking_type: 'chip' }) }))

        await userEvent.click(await screen.findByLabelText('Rank by Clock Time'))

        expect(placesByName()).toEqual(['1 Ann Clock', '2 Bea Chip'])
        expect(screen.getByText('*Results are ranked based upon the Clock Time and not the Chip Time.')).toBeInTheDocument()
    })

    it('explains mixed ranking', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, { event_year: makeYear({ ranking_type: 'mixed' }) }))
        expect(await screen.findByText('*Top 3 results are ranked by Clock Time, all other results ranked by Chip Time.')).toBeInTheDocument()
    })

    it('hides the ranking toggle and disclaimer when clock and chip times match', async () => {
        renderResults(makeResultsResponse({ '5K': [makeTimeResult({ seconds: 100, chip_seconds: 100 })] }))

        await screen.findByText('Test Race Results')
        expect(screen.queryByLabelText('Rank by Chip Time')).not.toBeInTheDocument()
        expect(document.getElementById('disclaimer')).toBeNull()
    })

    // What each runner was read as, in any order, and what their row says.
    it.each([
        ['a DNF after being read on the course', ['start', 'aid', 'dnf'], 'DNF'],
        ['a DNF after only starting', ['start', 'dnf'], 'DNF'],
        ['a DNS for someone who was read', ['start', 'dns'], 'DNS'],
        ['the finish, even when read again after it', ['start', 'finish', 'after'], '25:00.0'],
        ['the latest read of someone still on the course', ['start', 'aid'], 'Aid'],
    ])('shows %s', async (_, reads, shown) => {
        const results: Record<string, TimeResult> = {
            start: makeTimeResult({ seconds: 6, chip_seconds: 0, finish: false, occurence: 0, segment: 'Start', ranking: -1 }),
            aid: makeTimeResult({ seconds: 700, chip_seconds: 694, finish: false, segment: 'Aid', ranking: 1 }),
            finish: makeTimeResult({ seconds: 1500, chip_seconds: 1494 }),
            after: makeTimeResult({ seconds: 1600, chip_seconds: 1594, finish: false, segment: 'After', ranking: -1 }),
            // sent with no time
            dnf: makeTimeResult({ seconds: 0, chip_seconds: 0, type: 30, ranking: -1 }),
            dns: makeTimeResult({ seconds: 0, chip_seconds: 0, type: 31, ranking: -1 }),
        }
        for (const order of [reads, [...reads].reverse()]) {
            const { unmount } = renderResults(makeResultsResponse({ '5K': order.map(read => results[read]) }))
            await screen.findByText('Test Race Results')
            const rows = tableRows(screen.getByRole('table'))
            expect(rows).toHaveLength(1)
            expect(rows[0][rows[0].length - 1]).toBe(shown)
            unmount()
        }
    })

    describe('people who are still out', () => {
        const at = (bib: string, last: string, segment: string, seconds: number, ranking: number) => makeTimeResult({
            person_id: bib, bib, first: 'X', last, segment, location: segment, finish: false, seconds, chip_seconds: seconds, ranking })
        const segment = (name: string, distance_value: number, distance_unit = 'mi', distance_name = '5K') => ({
            location: name, distance_name, name, distance_value, distance_unit, gps: '', map_link: '' })
        const out = [at('1', 'Fourteen', 'Aid A', 7000, 1), at('2', 'Sixteen', 'Aid C', 9000, 5), at('3', 'Late', 'Aid B', 8500, 4), at('4', 'Early', 'Aid B', 8000, 3)]
        // one is in another unit, and another distance has the same names
        const segments = [segment('Aid A', 14), segment('Aid B', 15), segment('Aid C', 25.75, 'km'), segment('Aid A', 20, 'mi', '50K')]
        const show = (sent: unknown, results = out) => {
            const fetch = routeFetch({ '/results': makeResultsResponse({ '5K': results }), '/segments': sent })
            renderAt('/results/test-race', '/results/:slug/:year?', <Results />)
            return fetch
        }
        const order = () => tableRows(screen.getByRole('table')).map(row => row[2])

        it('are in order of how far they have gotten, then their places', async () => {
            show({ segments })
            await waitFor(() => { expect(order()).toEqual(['X Sixteen', 'X Early', 'X Late', 'X Fourteen']) })
        })

        it('are in order of who was there first when places are hidden', async () => {
            show({ segments }, out.map(result => ({ ...result, ranking: 0 })))
            await waitFor(() => { expect(order()).toEqual(['X Sixteen', 'X Early', 'X Late', 'X Fourteen']) })
        })

        it.each([[{ segments: null }], [() => new Response('{}', { status: 500 })]])('are still listed without segments', async (sent) => {
            vi.spyOn(console, 'error').mockImplementation(() => {})
            const fetch = show(sent)
            await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2) })
            expect(order()).toHaveLength(4)
        })

        it("don't need segments once everyone has finished", async () => {
            const fetch = show({ segments }, [makeTimeResult({ bib: '1' })])
            await screen.findByText('Jane Doe')
            expect(fetch).toHaveBeenCalledTimes(1)
        })
    })

    it("has no age group to pick for people who don't have one", async () => {
        renderResults(makeResultsResponse({
            '5K': [makeTimeResult({ bib: '1', age_group: '' }), makeTimeResult({ bib: '2', age_group: '30-39' }), makeTimeResult({ bib: '3', age_group: 'Under 20' })],
        }))
        await screen.findByText('Test Race Results')

        await userEvent.click(screen.getByRole('combobox'))

        expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual([
            'Sort by Ranking', 'Sort by Gender', 'Sort by Age Group', 'Show Only: Under 20', 'Show Only: 30-39'])
    })

    it('does not rank DNF results when re-ranking', async () => {
        const results = [
            ...clockVsChip(),
            makeTimeResult({ bib: '3', first: 'Cal', last: 'Dnf', seconds: 50, chip_seconds: 40, type: 30, ranking: 3 }),
        ]
        renderResults(makeResultsResponse({ '5K': results }))

        await userEvent.click(await screen.findByLabelText('Rank by Chip Time'))

        expect(placesByName()).toEqual(['1 Bea Chip', '2 Ann Clock', ' Cal Dnf'])
    })

    it('filters by name or bib from the search box', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }))
        const search = await screen.findByPlaceholderText('Search')

        await userEvent.type(search, 'bea')
        expect(placesByName()).toEqual(['2 Bea Chip'])

        await userEvent.clear(search)
        await userEvent.type(search, '1')
        expect(placesByName()).toEqual(['1 Ann Clock'])
    })

    it('shows a tab per distance', async () => {
        renderResults(makeResultsResponse({
            '5K': [makeTimeResult({ bib: '1', distance: '5K' })],
            '10K': [makeTimeResult({ bib: '2', distance: '10K' })],
        }))

        await screen.findByText('Test Race Results')
        expect(screen.getByRole('button', { name: '5K' })).toHaveAttribute('aria-pressed', 'false')
        expect(screen.getByRole('button', { name: '10K' })).toHaveAttribute('aria-pressed', 'false')
        expect(screen.getAllByRole('table')).toHaveLength(2)
    })

    describe('picking distance tabs', () => {
        function renderThreeDistances() {
            renderResults(makeResultsResponse({
                '5K': [makeTimeResult({ bib: '1', first: 'Ann', last: 'Five', distance: '5K' })],
                '10K': [makeTimeResult({ bib: '2', first: 'Bea', last: 'Ten', distance: '10K' })],
                'Half': [makeTimeResult({ bib: '3', first: 'Cat', last: 'Half', distance: 'Half' })],
            }))
        }

        function shownDistances() {
            return screen.getAllByRole('table').map(table => table.closest('[id]')!.id)
        }

        it('shows only the picked distance', async () => {
            renderThreeDistances()

            await userEvent.click(await screen.findByRole('button', { name: '10K' }))

            expect(shownDistances()).toEqual(['10K'])
            expect(screen.getByRole('button', { name: '10K' })).toHaveAttribute('aria-pressed', 'true')
            expect(screen.getByRole('button', { name: '10K' })).toHaveClass('active')
            // the other tabs stay so more can be picked
            expect(screen.getByRole('button', { name: '5K' })).toHaveAttribute('aria-pressed', 'false')
        })

        it('switches to another distance instead of adding it', async () => {
            renderThreeDistances()

            await userEvent.click(await screen.findByRole('button', { name: '5K' }))
            await userEvent.click(screen.getByRole('button', { name: 'Half' }))

            expect(shownDistances()).toEqual(['Half'])
            expect(screen.getByRole('button', { name: 'Half' })).toHaveAttribute('aria-pressed', 'true')
            expect(screen.getByRole('button', { name: '5K' })).toHaveAttribute('aria-pressed', 'false')
        })

        it('shows every distance again when the pick is cleared', async () => {
            renderThreeDistances()

            await userEvent.click(await screen.findByRole('button', { name: '5K' }))
            await userEvent.click(screen.getByRole('button', { name: '5K' }))

            expect(shownDistances()).toEqual(['5K', '10K', 'Half'])
            expect(screen.getByRole('button', { name: '5K' })).toHaveAttribute('aria-pressed', 'false')
        })

        it('shows every match when a search hides the picked distance', async () => {
            renderThreeDistances()
            await userEvent.click(await screen.findByRole('button', { name: '5K' }))
            const search = screen.getByPlaceholderText('Search')

            await userEvent.type(search, 'bea')
            expect(shownDistances()).toEqual(['10K'])

            // clearing the search brings the pick back
            await userEvent.clear(search)
            expect(shownDistances()).toEqual(['5K'])
        })

        it('can pick The Double', async () => {
            renderResults(makeResultsResponse({
                'Half': [makeTimeResult({ bib: '1', first: 'Dot', last: 'Double', division: 'The Double', finish: true })],
                'Full': [makeTimeResult({ bib: '1', first: 'Dot', last: 'Double', division: 'the-double', finish: true })],
            }))

            await userEvent.click(await screen.findByRole('button', { name: 'The Double' }))

            expect(shownDistances()).toEqual(['The Double'])
        })
    })

    describe('searching across distances', () => {
        function renderTwoDistances() {
            renderResults(makeResultsResponse({
                '5K': [makeTimeResult({ bib: '1', first: 'Ann', last: 'Short', distance: '5K' })],
                '10K': [makeTimeResult({ bib: '2', first: 'Bea', last: 'Long', distance: '10K' })],
            }))
        }

        it('hides the tabs and tables for distances where no one matches', async () => {
            renderTwoDistances()
            const search = await screen.findByPlaceholderText('Search')

            await userEvent.type(search, 'bea')
            expect(screen.queryByRole('button', { name: '5K' })).not.toBeInTheDocument()
            expect(screen.getByRole('button', { name: '10K' })).toBeInTheDocument()
            expect(screen.getAllByRole('table')).toHaveLength(1)
            expect(placesByName()).toEqual(['1 Bea Long'])

            await userEvent.clear(search)
            expect(screen.getByRole('button', { name: '5K' })).toBeInTheDocument()
            expect(screen.getAllByRole('table')).toHaveLength(2)
        })

        it('matches a bib in any distance', async () => {
            renderTwoDistances()

            await userEvent.type(await screen.findByPlaceholderText('Search'), '1')
            expect(screen.getByRole('button', { name: '5K' })).toBeInTheDocument()
            expect(screen.queryByRole('button', { name: '10K' })).not.toBeInTheDocument()
        })

        it('says so when no one matches anywhere', async () => {
            renderTwoDistances()

            await userEvent.type(await screen.findByPlaceholderText('Search'), 'zed')
            expect(screen.queryByRole('table')).not.toBeInTheDocument()
            expect(screen.getByText('No one matches your search.')).toBeInTheDocument()
        })

        it('hides The Double when no double entrant matches', async () => {
            renderResults(makeResultsResponse({
                'Half': [
                    makeTimeResult({ bib: '1', first: 'Dot', last: 'Double', division: 'The Double', finish: true }),
                    makeTimeResult({ bib: '2', first: 'Sam', last: 'Single', finish: true }),
                ],
                'Full': [makeTimeResult({ bib: '1', first: 'Dot', last: 'Double', division: 'the-double', finish: true })],
            }))
            const search = await screen.findByPlaceholderText('Search')
            expect(screen.getByRole('button', { name: 'The Double' })).toBeInTheDocument()

            await userEvent.type(search, 'sam')
            expect(screen.queryByRole('button', { name: 'The Double' })).not.toBeInTheDocument()
            expect(screen.getByRole('button', { name: 'Half' })).toBeInTheDocument()

            await userEvent.clear(search)
            await userEvent.type(search, 'dot')
            expect(screen.getByRole('button', { name: 'The Double' })).toBeInTheDocument()
        })
    })

    it('adds a tab for The Double when two distances have double entrants', async () => {
        renderResults(makeResultsResponse({
            'Half': [makeTimeResult({ bib: '1', division: 'The Double' })],
            'Full': [makeTimeResult({ bib: '1', division: 'the-double' })],
        }))

        expect(await screen.findByRole('button', { name: 'The Double' })).toBeInTheDocument()
    })

    it('lists every year newest first with the current one selected', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, {
            years: [
                makeYear({ year: '2020', date_time: '2020-06-01T08:00:00' }),
                makeYear({ year: '2018', date_time: '2018-06-01T08:00:00' }),
                makeYear({ year: '2019', date_time: '2019-06-01T08:00:00' }),
            ],
        }))

        await screen.findByText('Test Race Results')
        expect(await yearOptions()).toEqual(['2020*', '2019', '2018'])
    })

    it('orders named years by date', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, {
            years: [
                makeYear({ year: '2025-May', date_time: '2025-05-01T08:00:00' }),
                makeYear({ year: '2025-October', date_time: '2025-10-01T08:00:00' }),
                makeYear({ year: '2024-October', date_time: '2024-10-01T08:00:00' }),
                makeYear({ year: '2025-June', date_time: '2025-06-01T08:00:00' }),
            ],
            event_year: makeYear({ year: '2025-October', date_time: '2025-10-01T08:00:00' }),
        }))

        await screen.findByText('Test Race Results')
        expect(await yearOptions()).toEqual(['2025-October*', '2025-June', '2025-May', '2024-October'])
    })

    describe('a link without a year', () => {
        const nextYear = new Date().getFullYear() + 1
        const future = makeYear({ year: `${nextYear}`, date_time: `${nextYear}-06-01T15:00:00Z` })
        const past = ['2019', '2020'].map(year => makeYear({ year, date_time: `${year}-06-01T15:00:00Z` }))

        // The API picks the newest year when it isn't given one. Only the years in `withEntries` have results.
        function newestFirst(years: EventYear[], withEntries: string[], url = '/results/test-race') {
            const asked: (string | undefined)[] = []
            routeFetch({
                '/results': (_url: string, init?: RequestInit) => {
                    const { year } = JSON.parse(init!.body as string) as { year?: string }
                    asked.push(year)
                    const event_year = years.find(y => y.year === year) ?? years[years.length - 1]
                    return new Response(JSON.stringify(makeResultsResponse(
                        withEntries.includes(event_year.year) ? { '5K': clockVsChip() } : {},
                        { event: makeEvent({ name: `Race ${event_year.year}` }), years, event_year },
                    )), { status: 200 })
                },
            })
            renderAt(url, '/results/:slug/:year?', <Results />)
            return asked
        }

        it('skips a year that is still to come and has no entries', async () => {
            const asked = newestFirst([...past, future], ['2019', '2020'])
            expect(await screen.findByText('Race 2020 Results')).toBeInTheDocument()
            expect(asked).toEqual([undefined, '2020'])
            // it can still be picked
            expect(await yearOptions()).toEqual([`${nextYear}`, '2020*', '2019'])
        })

        it('opens a year that is still to come once it has entries', async () => {
            newestFirst([...past, future], ['2020', `${nextYear}`])
            expect(await screen.findByText(`Race ${nextYear} Results`)).toBeInTheDocument()
        })

        it('opens a race on its day, before it has entries', async () => {
            const noon = new Date()
            noon.setHours(12, 0, 0, 0)
            newestFirst([...past, makeYear({ year: 'today', date_time: noon.toISOString() })], ['2020'])
            expect(await screen.findByText('Race today Results')).toBeInTheDocument()
        })

        it('opens the only year there is', async () => {
            newestFirst([future], [])
            expect(await screen.findByText(`Race ${nextYear} Results`)).toBeInTheDocument()
        })

        it('opens the year a link asks for', async () => {
            const asked = newestFirst([...past, future], ['2020'], `/results/test-race/${nextYear}`)
            expect(await screen.findByText(`Race ${nextYear} Results`)).toBeInTheDocument()
            expect(asked).toEqual([`${nextYear}`])
        })
    })

    describe('switching years', () => {
        const allYears = ['2020', '2019', '2018'].map(year => makeYear({ year, date_time: `${year}-06-01T08:00:00` }))

        // Answers each /results request for its year, holding back any year listed in `held`
        // until the test releases it.
        function yearFetch(held: string[] = []) {
            const release: Record<string, () => void> = {}
            routeFetch({
                '/results': (_url: string, init?: RequestInit) => {
                    const { year } = JSON.parse(init!.body as string) as { year?: string }
                    const y = year ?? '2020'
                    const body = makeResultsResponse({ '5K': clockVsChip() }, {
                        event: makeEvent({ name: `Race ${y}` }),
                        years: allYears,
                        event_year: makeYear({ year: y, date_time: `${y}-06-01T08:00:00` }),
                    })
                    const respond = () => new Response(JSON.stringify(body), { status: 200 })
                    if (!held.includes(y)) {
                        return respond()
                    }
                    return new Promise<Response>(resolve => { release[y] = () => resolve(respond()) })
                },
            })
            return release
        }

        it('shows loading and then the new year without a page reload', async () => {
            const release = yearFetch(['2018'])
            renderAt('/results/test-race', '/results/:slug/:year?', <Results />)

            await pickYear('2018')

            expect(screen.getByTestId('location')).toHaveTextContent('/results/test-race/2018')
            expect(screen.getByText('Loading...')).toBeInTheDocument()
            expect(screen.queryByText('Race 2020 Results')).not.toBeInTheDocument()

            release['2018']()
            expect(await screen.findByText('Race 2018 Results')).toBeInTheDocument()
        })

        it('ignores a slow response for a year the user already left', async () => {
            // Stands in for back/forward: the year dropdown is hidden while a year is loading.
            function GoTo2019() {
                const navigate = useNavigate()
                return <button onClick={() => { void navigate('/results/test-race/2019') }}>go 2019</button>
            }
            const release = yearFetch(['2018'])
            renderAt('/results/test-race', '/results/:slug/:year?', <><Results /><GoTo2019 /></>)

            await pickYear('2018')
            expect(screen.getByText('Loading...')).toBeInTheDocument()
            await userEvent.click(screen.getByRole('button', { name: 'go 2019' }))
            expect(await screen.findByText('Race 2019 Results')).toBeInTheDocument()

            release['2018']()
            await new Promise(resolve => setTimeout(resolve, 50))
            expect(screen.getByText('Race 2019 Results')).toBeInTheDocument()
            expect(screen.queryByText('Race 2018 Results')).not.toBeInTheDocument()
        })
    })

    it('shows the course certification for a single distance', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, { distances: [{ name: '5K', certification: 'WA-12345' }] }))
        expect(await screen.findByText('Course Certification: WA-12345')).toBeInTheDocument()
    })

    it('says when there are no results', async () => {
        renderResults(makeResultsResponse({}))
        expect(await screen.findByText('No results to display.')).toBeInTheDocument()
    })

    it('shows the error page for a missing event', async () => {
        routeFetch({})
        renderAt('/results/nope', '/results/:slug/:year?', <Results />)
        expect(await screen.findByText('You appear to be off course.')).toBeInTheDocument()
    })

    it("goes back to how a backyard ultra was when it isn't ranked by the other time anymore", async () => {
        const runner = { bib: '1', first: 'Ann', last: 'Laps', seconds: 1800, chip_seconds: 1790 }
        renderResults(makeResultsResponse({ 'Backyard': [
            makeTimeResult({ ...runner, segment: 'Hour 1', occurence: 1, finish: true, ranking: 1 }),
            makeTimeResult({ ...runner, segment: 'Start 2', occurence: 2, finish: false, seconds: 3600, chip_seconds: 3590 }),
        ] }, { event: makeEvent({ type: 'backyardultra' }) }))

        const rank = await screen.findByLabelText('Rank by Cumulative Time')
        const before = document.querySelector('tbody')!.textContent
        fireEvent.click(rank)
        fireEvent.click(rank)
        expect(document.querySelector('tbody')!.textContent).toBe(before)
    })

    it('labels backyard ultra ranking as cumulative time', async () => {
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, { event: makeEvent({ type: 'backyardultra' }) }))
        expect(await screen.findByLabelText('Rank by Cumulative Time')).toBeInTheDocument()
        expect(screen.getByText('*Results are ranked based upon the Elapsed Time and not the Cumulative Time.')).toBeInTheDocument()
    })

    it('shows each distance of a mixed event the way it is scored', async () => {
        const timed = clockVsChip().map(res => ({ ...res, distance_type: 'time' }))
        renderResults(makeResultsResponse({ '5K': clockVsChip(), '6 Hour': timed }, { event: makeEvent({ type: 'mixed' }) }))
        expect(await screen.findAllByRole('table')).toHaveLength(2)
        expect(screen.getAllByRole('columnheader', { name: 'Clock Time' })).toHaveLength(1)
        expect(screen.getAllByRole('columnheader', { name: 'Time' })).toHaveLength(1)
        expect(screen.getByLabelText('Rank by Chip Time')).toBeInTheDocument()
    })

    it('hides the ranking toggle when every distance of a mixed event is time based', async () => {
        const timed = clockVsChip().map(res => ({ ...res, distance_type: 'time' }))
        renderResults(makeResultsResponse({ '6 Hour': timed }, { event: makeEvent({ type: 'mixed' }) }))
        expect(await screen.findAllByRole('columnheader', { name: 'Time' })).toHaveLength(1)
        expect(screen.queryByLabelText('Rank by Chip Time')).not.toBeInTheDocument()
    })

    describe("when places aren't displayed", () => {
        const hidden = { ranking: 0, age_ranking: 0, gender_ranking: 0 }
        const runner = (bib: string, seconds: number, chip_seconds: number, overrides: Partial<TimeResult> = {}) =>
            makeTimeResult({ person_id: bib, bib, seconds, chip_seconds, ...hidden, ...overrides })
        const dnf = runner('8', 0, 0, { type: 30, ranking: -1 })
        const dns = runner('9', 0, 0, { type: 31, ranking: -1 })
        const finishers = [runner('5', 104, 50), dns, runner('2', 101, 98), runner('4', 103, 60), dnf, runner('1', 100, 99), runner('3', 102, 97)]

        /** The bibs in the table, checking that no places are shown. */
        function bibs() {
            const rows = tableRows(screen.getByRole('table'))
            rows.forEach(row => expect([row[1], row[4], row[6]]).toEqual(['', '', '']))
            return rows.map(row => row[0])
        }

        it.each([
            ['gun', ['1', '2', '3', '4', '5', '8', '9'], 'Rank by Chip Time', ['5', '4', '3', '2', '1', '8', '9']],
            ['chip', ['5', '4', '3', '2', '1', '8', '9'], 'Rank by Clock Time', ['1', '2', '3', '4', '5', '8', '9']],
            ['mixed', ['1', '2', '3', '5', '4', '8', '9'], 'Rank by Chip Time', ['5', '4', '3', '2', '1', '8', '9']],
        ])('puts finishers in order for %s ranking', async (ranking_type, order, box, switched) => {
            renderResults(makeResultsResponse({ '5K': finishers }, { event_year: makeYear({ ranking_type }) }))
            await screen.findByText('Test Race Results')
            expect(bibs()).toEqual(order)

            await userEvent.click(screen.getByLabelText(box))

            expect(bibs()).toEqual(switched)
        })

        it('keeps people still on the course below everyone who finished', async () => {
            const aid = runner('6', 90, 90, { finish: false, segment: 'Aid' })
            renderResults(makeResultsResponse({ '5K': [aid, ...finishers] }))
            await screen.findByText('Test Race Results')
            expect(bibs()).toEqual(['1', '2', '3', '4', '5', '6', '8', '9'])
        })

        it('goes by laps in a time based event', async () => {
            const lap = (bib: string, occurence: number, seconds: number, chip: number) => runner(bib, seconds, chip, { occurence })
            renderResults(makeResultsResponse({ '6 Hour': [lap('2', 1, 500, 500), lap('1', 1, 600, 600), lap('1', 2, 1200, 1190), lap('3', 1, 700, 600), lap('3', 2, 1250, 1150)] },
                { event: makeEvent({ type: 'time' }), event_year: makeYear({ ranking_type: 'chip' }) }))
            await screen.findByText('Test Race Results')
            expect(bibs()).toEqual(['3', '1', '2'])
        })

        it('goes by hours in a backyard ultra, even when someone has started the next one', async () => {
            const lap = (bib: string, occurence: number, seconds: number, chip: number) => runner(bib, seconds, chip, { occurence })
            renderResults(makeResultsResponse({ 'Backyard': [
                lap('1', 1, 2900, 2900), lap('1', 2, 3600, 2900), lap('2', 1, 3000, 2800), lap('3', 1, 3100, 3100), lap('3', 2, 3600, 3100), lap('3', 3, 6500, 6000),
            ] }, { event: makeEvent({ type: 'backyardultra' }), event_year: makeYear({ ranking_type: 'chip' }) }))
            await screen.findByText('Test Race Results')
            expect(bibs()).toEqual(['3', '2', '1'])
        })
    })

    it.each(['distance', 'time', 'backyardultra'])('sorts age groups youngest first in a %s event', async type => {
        const groups = ['Over 70', '30-39', 'Clydesdale', 'Under 20', '20-29']
        renderResults(makeResultsResponse({ '5K': groups.map((age_group, index) =>
            makeTimeResult({ bib: age_group, age_group, ranking: index + 1, seconds: 100 + index, chip_seconds: 100 + index })) }, { event: makeEvent({ type }) }))
        await screen.findByText('Test Race Results')

        await userEvent.click(screen.getByRole('combobox'))
        await userEvent.click(screen.getByRole('option', { name: 'Sort by Age Group' }))

        expect(tableRows(screen.getByRole('table')).map(row => row[0])).toEqual(['Under 20', '20-29', '30-39', 'Over 70', 'Clydesdale'])
    })

    it.each(['distance', 'time', 'backyardultra'])('shows only the picked age group in a %s event', async type => {
        const runners = [['1', '30-39', 'M'], ['2', '20-29', 'F'], ['3', '30-39', 'F'], ['4', '', 'F'], ['5', '30-39', 'M']]
        renderResults(makeResultsResponse({ '5K': runners.map(([bib, age_group, gender], index) =>
            makeTimeResult({ bib, age_group, gender, ranking: index + 1, seconds: 100 + index, chip_seconds: 100 + index })) }, { event: makeEvent({ type }) }))
        await screen.findByText('Test Race Results')

        await userEvent.click(screen.getByRole('combobox'))
        await userEvent.click(screen.getByRole('option', { name: 'Show Only: 30-39' }))

        expect(tableRows(screen.getByRole('table')).map(row => row[0])).toEqual(['3', '1', '5'])
    })

    it('sorts age groups youngest first in The Double', async () => {
        const groups = ['Over 70', '30-39', 'Under 20']
        const entrants = (seconds: number) => groups.map((age_group, index) =>
            makeTimeResult({ bib: `${index}`, first: age_group, last: '', age_group, division: 'The Double', seconds: seconds + index, chip_seconds: seconds + index }))
        renderResults(makeResultsResponse({ 'Half': entrants(100), 'Full': entrants(200) }))
        await userEvent.click(await screen.findByRole('button', { name: 'The Double' }))

        await userEvent.click(screen.getByRole('combobox'))
        await userEvent.click(screen.getByRole('option', { name: 'Sort by Age Group' }))

        expect(tableRows(screen.getByRole('table')).map(row => row[1].trim())).toEqual(['Under 20', '30-39', 'Over 70'])
    })

    it('has no text alert forms during the event', async () => {
        vi.stubEnv('VITE_TEXT_ALERTS', 'on')
        renderResults(makeResultsResponse({ '5K': clockVsChip() }, {
            event_year: makeYear({ date_time: new Date().toISOString(), days_allowed: 1 }),
            participants: [{ bib: '1', first: 'Ann', last: 'Clock', gender: 'F', distance: '5K', age_group: '30-39' }],
        }))
        await screen.findByText('Test Race Results')
        expect(screen.queryByText(/text alerts/)).not.toBeInTheDocument()
        expect(screen.queryByLabelText('Phone')).not.toBeInTheDocument()
        vi.unstubAllEnvs()
    })
})

describe('Status page', () => {
    function renderStatus(results: { [distance: string]: TimeResult[] }, search = '') {
        routeFetch({ '/results': makeResultsResponse(results) })
        renderAt(`/results/test-race/status${search}`, '/results/:slug/:year?/status', <Status />)
    }

    function statusOf(bib: number) {
        const cell = screen.getAllByText(String(bib)).find(el => el.classList.contains('status-col'))!
        return Array.from(cell.classList).find(c => /^status-\d$/.test(c))
    }

    it('colors each bib by its status', async () => {
        renderStatus({
            '5K': [
                makeTimeResult({ bib: '101', finish: true }),
                makeTimeResult({ bib: '102', finish: false, segment: 'Mile 1' }),
                makeTimeResult({ bib: '103', type: 30 }),
                makeTimeResult({ bib: '105', finish: true, type: 31 }),
                makeTimeResult({ bib: '115', finish: true }),
            ],
        })

        await screen.findByText('Finished')
        expect(statusOf(101)).toBe('status-2')
        expect(statusOf(102)).toBe('status-1')
        expect(statusOf(103)).toBe('status-3')
        expect(statusOf(104)).toBe('status-0')
        // someone who didn't start isn't a finisher, even though their result is for the finish
        expect(statusOf(105)).toBe('status-0')
        expect(statusOf(115)).toBe('status-2')
        // the title is set in an effect once the page has drawn
        await waitFor(() => { expect(document.title).toBe('Chronokeep - 2020 Test Race Status') })
    })

    it('shows the highest bib when the range is a multiple of ten', async () => {
        renderStatus({
            '5K': [
                makeTimeResult({ bib: '1', finish: true }),
                makeTimeResult({ bib: '11', finish: true }),
            ],
        })

        await screen.findByText('Finished')
        expect(statusOf(11)).toBe('status-2')
    })

    it('starts a new table after a large gap in the bibs', async () => {
        renderStatus({
            '5K': [
                makeTimeResult({ bib: '1001', finish: true }),
                makeTimeResult({ bib: '1', finish: true }),
                // 30 more is still the same table
                makeTimeResult({ bib: '31', finish: true }),
                // 31 more isn't
                makeTimeResult({ bib: '62', finish: true }),
                makeTimeResult({ bib: '100000', finish: false, segment: 'Mile 1' }),
            ],
        })

        await screen.findByText('Finished')
        const tables = screen.getAllByTestId('status-table')
        expect(tables.map(table => table.querySelector('.status-col')!.textContent)).toEqual(['1', '62', '1001', '100000'])
        expect(tables.map(table => table.querySelectorAll('.status-col').length)).toEqual([40, 10, 10, 10])
        expect(tables.every(table => table.querySelector('.row-last') !== null)).toBe(true)
        expect(statusOf(20)).toBe('status-0')
        expect(statusOf(1001)).toBe('status-2')
        expect(statusOf(100000)).toBe('status-1')
        expect(screen.queryByText('500')).toBeNull()
    })

    it('lets the gap between tables be changed', async () => {
        renderStatus({ '5K': ['1', '12', '62'].map(bib => makeTimeResult({ bib, finish: true })) })

        const gap = await screen.findByLabelText('Missing bibs before a new table')
        const count = () => screen.getAllByTestId('status-table').length
        expect(gap).toHaveValue(30)
        expect(count()).toBe(2)
        // the 10 bibs between 1 and 12 are enough now
        fireEvent.change(gap, { target: { value: '10' } })
        expect(count()).toBe(3)
        expect(screen.getByTestId('location')).toHaveTextContent('/results/test-race/status?gap=10')
        fireEvent.change(gap, { target: { value: '100' } })
        expect(count()).toBe(1)
        // empty and 0 use the usual gap
        fireEvent.change(gap, { target: { value: '0' } })
        expect(count()).toBe(2)
        fireEvent.change(gap, { target: { value: '' } })
        expect(count()).toBe(2)
        expect(screen.getByTestId('location')).not.toHaveTextContent('gap')
    })

    it('never shows a bib in two tables', async () => {
        renderStatus({ '5K': ['1', '5', '15'].map(bib => makeTimeResult({ bib, finish: true })) }, '?gap=1')
        await screen.findByText('Finished')
        // 5 is already on the first row
        expect(screen.getAllByTestId('status-table')).toHaveLength(2)
        expect(screen.getAllByText('5')).toHaveLength(1)
        expect(statusOf(5)).toBe('status-2')
    })

    it.each([['?gap=10', 3], ['?gap=abc', 2]])('reads the gap from the address %s', async (search, tables) => {
        renderStatus({ '5K': ['1', '12', '62'].map(bib => makeTimeResult({ bib, finish: true })) }, search)
        await screen.findByText('Finished')
        expect(screen.getAllByTestId('status-table')).toHaveLength(tables)
    })

    it('refuses to draw non-numeric bibs', async () => {
        renderStatus({ '5K': [makeTimeResult({ bib: 'A1' })] })
        expect(await screen.findByText('Non-number bib found. Unable to process.')).toBeInTheDocument()
    })

    it('says when there is nothing to show', async () => {
        renderStatus({})
        expect(await screen.findByText('No status information to display.')).toBeInTheDocument()
    })
})

describe('Awards page', () => {
    function renderAwards(url = '/awards/test-race') {
        routeFetch({
            '/results': makeResultsResponse({
                '5K': [
                    makeTimeResult({ bib: '1', first: 'Ann', last: 'Fast', ranking: 1, gender_ranking: 1, age_ranking: 1 }),
                ],
            }),
        })
        renderAt(url, '/awards/:slug/:year?', <Awards />)
    }

    it('uses the default options and writes them to the url', async () => {
        renderAwards()

        expect(await screen.findByText('2020 Test Race Awards')).toBeInTheDocument()
        expect(screen.getByLabelText('Number of Overall Awards')).toHaveValue('3')
        expect(screen.getByLabelText('Number of Age Group Awards')).toHaveValue('3')
        expect(screen.getByLabelText('Include overall in age groups?')).toBeChecked()
        expect(screen.getByLabelText('Display Masters Group?')).not.toBeChecked()
        expect(screen.getByTestId('location')).toHaveTextContent('/awards/test-race?ov=3&ag=3&inc=true&gmas=false&mas=false')
    })

    it('keeps the award options when picking another year', async () => {
        routeFetch({
            '/results': makeResultsResponse({}, { years: [makeYear({ year: '2020' }), makeYear({ year: '2019', date_time: '2019-06-01T08:00:00' })] }),
        })
        renderAt('/awards/test-race?ov=5&ag=1&inc=false&gmas=true&mas=true', '/awards/:slug/:year?', <Awards />)

        await screen.findByText('2020 Test Race Awards')
        await pickYear('2019')

        expect(screen.getByTestId('location')).toHaveTextContent('/awards/test-race/2019?ov=5&ag=1&inc=false&gmas=true&mas=true')
    })

    it.each(['true', 'false'])('gives people without an age group overall awards only, with overall included in age groups %s', async inc => {
        routeFetch({
            '/results': makeResultsResponse({
                '5K': [
                    makeTimeResult({ person_id: '1', bib: '1', first: 'Ann', last: 'None', age_group: '', ranking: 1 }),
                    makeTimeResult({ person_id: '2', bib: '2', first: 'Bea', last: 'None', age_group: '', ranking: 2 }),
                    makeTimeResult({ person_id: '3', bib: '3', first: 'Cat', last: 'Grouped', age_group: '30-39', ranking: 3 }),
                ],
            }),
        })
        renderAt(`/awards/test-race?ov=1&ag=3&inc=${inc}&gmas=false&mas=false`, '/awards/:slug/:year?', <Awards />)
        await screen.findByText('2020 Test Race Awards')

        expect(screen.getAllByRole('table').map(table => table.querySelector('th')!.textContent)).toEqual(['Female Overall', 'Female 30-39'])
        expect(screen.getByText('Ann None')).toBeInTheDocument()
        expect(screen.queryByText('Bea None')).not.toBeInTheDocument()
    })

    it('reads options from the url', async () => {
        renderAwards('/awards/test-race?ov=5&ag=1&inc=false&mas=true&gmas=true')

        await screen.findByText('2020 Test Race Awards')
        expect(screen.getByLabelText('Number of Overall Awards')).toHaveValue('5')
        expect(screen.getByLabelText('Number of Age Group Awards')).toHaveValue('1')
        expect(screen.getByLabelText('Include overall in age groups?')).not.toBeChecked()
        expect(screen.getByLabelText('Display Masters Group?')).toBeChecked()
        expect(screen.getByLabelText('Display Grand Masters Group?')).toBeChecked()
    })

    it('updates the url when options change', async () => {
        renderAwards()
        await screen.findByText('2020 Test Race Awards')

        fireEvent.change(screen.getByLabelText('Number of Overall Awards'), { target: { value: '7' } })
        await userEvent.click(screen.getByLabelText('Display Masters Group?'))

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('ov=7&ag=3&inc=true&gmas=false&mas=true'))
    })

    it('says when there are no awards', async () => {
        routeFetch({ '/results': makeResultsResponse({}) })
        renderAt('/awards/test-race', '/awards/:slug/:year?', <Awards />)
        expect(await screen.findByText('No awards to display.')).toBeInTheDocument()
    })
})

describe('Awards page for a backyard ultra', () => {
    it('lists each person once, with the last hour they finished', async () => {
        const hour = (person: string, name: string, num: number, ranking: number) => makeTimeResult({
            person_id: person, bib: person, first: name, last: 'Loop', occurence: num * 2, ranking, seconds: num * 3600, distance_type: 'backyardultra',
        })
        routeFetch({
            '/results': makeResultsResponse({
                'Backyard': [hour('1', 'Ann', 1, 1), hour('2', 'Bea', 1, 2), hour('1', 'Ann', 2, 1), hour('2', 'Bea', 2, 2), hour('1', 'Ann', 3, 1)],
            }, { event: makeEvent({ type: 'backyardultra' }) }),
        })
        renderAt('/awards/test-race?ov=3&ag=3&inc=false', '/awards/:slug/:year?', <Awards />)

        const table = await screen.findByRole('table')
        expect(within(table).getAllByRole('link').map(link => link.textContent)).toEqual(['Ann Loop', 'Bea Loop'])
        expect(table).toHaveTextContent('3:00:00')
        expect(table).not.toHaveTextContent('1:00:00')
    })
})

describe('TeamResults page', () => {
    it('leaves out not ranked people', async () => {
        renderTeams([
            member('1', 'F', 1),
            member('2', 'F', 2),
            member('3', 'M', 3),
            member('4', 'M', 4),
            { ...member('9', 'F', 0), type: 15 },
        ])

        expect(await screen.findByText(/Runner1/)).toBeInTheDocument()
        expect(screen.queryByText(/Runner9/)).not.toBeInTheDocument()
    })

    function member(bib: string, gender: string, ranking: number, division = 'Team A') {
        return makeTimeResult({ bib, first: `Runner${bib}`, last: division, gender, ranking, division, seconds: ranking * 100 })
    }

    function renderTeams(results: TimeResult[]) {
        routeFetch({ '/results': makeResultsResponse({ '5K': results }) })
        renderAt('/team-results/test-race', '/team-results/:slug/:year?', <TestErrorBoundary><TeamResults /></TestErrorBoundary>)
    }

    it('scores qualifying teams by the places of two women and two others', async () => {
        renderTeams([
            member('1', 'M', 1, 'Team A'),
            member('2', 'F', 2, 'Team B'),
            member('3', 'F', 3, 'Team A'),
            member('4', 'F', 4, 'Team B'),
            member('5', 'M', 5, 'Team B'),
            member('6', 'F', 6, 'Team A'),
            member('7', 'M', 7, 'Team B'),
            member('8', 'M', 8, 'Team A'),
            // individuals without a team don't take a place
            makeTimeResult({ bib: '9', ranking: 9, division: '' }),
        ])

        expect(await screen.findByText('Team Rankings')).toBeInTheDocument()
        const rows = tableRows(screen.getByRole('table')).map(r => r.slice(0, 3))
        // Team B: 2 + 4 + 5 + 7 = 18, Team A: 3 + 6 + 1 + 8 = 18 -> tie keeps insertion order
        expect(rows).toEqual([
            ['1', 'Team A', '18'],
            ['2', 'Team B', '18'],
        ])
    })

    it('ignores DNF results when counting members', async () => {
        renderTeams([
            member('1', 'F', 1),
            member('2', 'F', 2),
            member('3', 'M', 3),
            member('4', 'M', 4),
            { ...member('5', 'M', 5), type: 30 },
            member('6', 'F', 6, 'Team B'),
            member('7', 'F', 7, 'Team B'),
            member('8', 'M', 8, 'Team B'),
            member('9', 'M', 9, 'Team B'),
        ])

        await screen.findByText('Team Rankings')
        expect(tableRows(screen.getByRole('table')).map(r => r.slice(0, 3))).toEqual([
            ['1', 'Team A', '10'],
            ['2', 'Team B', '26'],
        ])
    })

    it('says when there are no team results', async () => {
        renderTeams([makeTimeResult({ division: '' })])
        expect(await screen.findByText('No results to display.')).toBeInTheDocument()
    })

    it('handles a distance where no team qualifies', async () => {
        renderTeams([
            member('1', 'F', 1),
            member('2', 'F', 2),
            member('3', 'M', 3),
        ])
        await waitFor(() => expect(screen.queryByText('Loading')).not.toBeInTheDocument())
        expect(screen.queryByTestId('crashed')).not.toBeInTheDocument()
        expect(screen.getByText('Team Rankings')).toBeInTheDocument()
        expect(screen.getByText('No results to display.')).toBeInTheDocument()
    })
})

describe('championship pages with not ranked people', () => {
    it.each(['pntf', 'pntf-awards'])('leaves them out of %s', async (page) => {
        const adult = (bib: string, first: string, seconds: number, type: number) => makeTimeResult({ person_id: bib, bib, first, last: 'Runner', seconds, type, division: 'pntf' })
        routeFetch({ '/results': makeResultsResponse({ '10K': [adult('1', 'Unranked', 100, 15), adult('2', 'Ranked', 200, 0)] }) })
        renderAt(`/${page}/test-race`, `/${page}/:slug/:year?`, <PNTF page={page} />)

        expect((await screen.findAllByText('Ranked Runner')).length).toBeGreaterThan(0)
        expect(screen.queryByText('Unranked Runner')).not.toBeInTheDocument()
    })

    it.each(['ytp-awards', 'pntf-youth', 'ytp-series'])('leaves them out of %s', async (page) => {
        const youth = (bib: string, first: string, seconds: number, type: number) => makeTimeResult({ person_id: bib, bib, first, last: 'Runner', age: 12, seconds, type, division: 'ytp' })
        routeFetch({
            '/results': makeResultsResponse({ '3K': [youth('1', 'Unranked', 100, 15), youth('2', 'Ranked', 200, 0)] }),
            'ytp-standings.csv': () => new Response('', { status: 200 }),
        })
        renderAt(`/${page}/test-race`, `/${page}/:slug/:year?`, <YTP page={page} />)

        expect((await screen.findAllByText('Ranked Runner')).length).toBeGreaterThan(0)
        expect(screen.queryByText('Unranked Runner')).not.toBeInTheDocument()
    })
})

describe('PNTF page', () => {
    function pntfResults() {
        return {
            '10K': [
                makeTimeResult({ bib: '1', first: 'Wendy', last: 'Open', gender: 'F', age: 25, seconds: 2000, division: 'pntf' }),
                makeTimeResult({ bib: '2', first: 'Mary', last: 'Masters', gender: 'F', age: 45, seconds: 2100, division: 'pntf' }),
                makeTimeResult({ bib: '3', first: 'Mo', last: 'Man', gender: 'M', age: 30, seconds: 1900, division: 'pntf' }),
                makeTimeResult({ bib: '4', first: 'Joe', last: 'Public', gender: 'M', age: 30, seconds: 1000, division: '' }),
            ],
            '3K': [
                makeTimeResult({ bib: '5', first: 'Kid', last: 'Runner', gender: 'F', age: 12, seconds: 900, division: 'ytp' }),
            ],
        }
    }

    it('splits championship and youth results', async () => {
        routeFetch({ '/results': makeResultsResponse(pntfResults()) })
        renderAt('/pntf/test-race', '/pntf/:slug/:year?', <PNTF page="pntf" />)

        expect(await screen.findByText('PNTF Championship Rankings')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Open & Masters Championship' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Youth Championship' })).toBeInTheDocument()
        // non-championship runners are left out
        expect(screen.queryByText('Joe Public')).not.toBeInTheDocument()
        expect(screen.getByText('Kid Runner')).toBeInTheDocument()
    })

    it('ranks women and men separately, with masters places', async () => {
        routeFetch({ '/results': makeResultsResponse({ '10K': pntfResults()['10K'] }) })
        renderAt('/pntf/test-race', '/pntf/:slug/:year?', <PNTF page="pntf" />)

        await screen.findByText('PNTF Championship Rankings')
        const rows = tableRows(screen.getByRole('table'))
        const byName = (name: string) => rows.find(r => r.some(c => c === name))!
        // Place, Masters, Name, Overall ...
        expect(byName('Wendy Open').slice(0, 4)).toEqual(['1', '', 'Wendy Open', '2'])
        expect(byName('Mary Masters').slice(0, 4)).toEqual(['2', '1', 'Mary Masters', '3'])
        expect(byName('Mo Man').slice(0, 4)).toEqual(['1', '', 'Mo Man', '1'])
    })

    it('treats a gender of "Female" as a woman', async () => {
        routeFetch({
            '/results': makeResultsResponse({
                '10K': [makeTimeResult({ bib: '1', first: 'Fran', last: 'Female', gender: 'Female', age: 30, division: 'pntf' })],
            }),
        })
        renderAt('/pntf/test-race', '/pntf/:slug/:year?', <PNTF page="pntf" />)

        await screen.findByText('PNTF Championship Rankings')
        expect(screen.getByText('Women')).toBeInTheDocument()
        expect(screen.queryByText('Non-Binary')).not.toBeInTheDocument()
    })

    // the results API gives anyone who dropped out or didn't start a time of 1,000,000 seconds
    const out = { seconds: 1000000, finish: true, division: 'pntf', gender: 'F' }

    it.each([3, 30, 31])('puts type %i last without a place', async (type) => {
        routeFetch({
            '/results': makeResultsResponse({
                '10K': [
                    makeTimeResult({ ...out, bib: '1', first: 'Dee', last: 'Out', age: 45, type }),
                    makeTimeResult({ bib: '2', first: 'Mary', last: 'Masters', gender: 'F', age: 45, seconds: 2100, division: 'pntf' }),
                    makeTimeResult({ bib: '3', first: 'Wendy', last: 'Open', gender: 'F', age: 25, seconds: 2000, division: 'pntf' }),
                ],
            }),
        })
        renderAt('/pntf/test-race', '/pntf/:slug/:year?', <PNTF page="pntf" />)

        await screen.findByText('PNTF Championship Rankings')
        const rows = tableRows(screen.getByRole('table')).filter(r => r.length > 3)
        expect(rows.map(r => r.slice(0, 4))).toEqual([
            ['1', '', 'Wendy Open', '1'],
            ['2', '1', 'Mary Masters', '2'],
            ['', '', 'Dee Out', ''],
        ])
        expect(rows[2].join(' ')).not.toMatch(/\d(st|nd|rd|th)/)
    })

    it('does not give awards to people who dropped out', async () => {
        routeFetch({
            '/results': makeResultsResponse({
                '10K': [
                    makeTimeResult({ bib: '3', first: 'Wendy', last: 'Open', gender: 'F', age: 25, seconds: 2000, division: 'pntf' }),
                    makeTimeResult({ ...out, bib: '1', first: 'Dee', last: 'Out', age: 25, type: 30 }),
                ],
            }),
        })
        renderAt('/pntf-awards/test-race', '/pntf-awards/:slug/:year?', <PNTF page="pntf-awards" />)

        expect(await screen.findByText('Wendy Open')).toBeInTheDocument()
        expect(screen.queryByText('Dee Out')).not.toBeInTheDocument()
    })

    it('leaves youth out of the awards page', async () => {
        routeFetch({ '/results': makeResultsResponse(pntfResults()) })
        renderAt('/pntf-awards/test-race', '/pntf-awards/:slug/:year?', <PNTF page="pntf-awards" />)

        expect(await screen.findByText('PNTF Championship Awards')).toBeInTheDocument()
        expect(screen.queryByText('Kid Runner')).not.toBeInTheDocument()
        expect(screen.getByText('Wendy Open')).toBeInTheDocument()
    })

    it('says when there are no championship results', async () => {
        routeFetch({ '/results': makeResultsResponse({ '5K': [makeTimeResult({ division: '' })] }) })
        renderAt('/pntf/test-race', '/pntf/:slug/:year?', <PNTF page="pntf" />)
        expect(await screen.findByText('No results to display.')).toBeInTheDocument()
    })
})

describe('YTP page with people who dropped out or have long names', () => {
    function youth(bib: string, first: string, last: string, seconds: number, extra: Partial<TimeResult> = {}) {
        return makeTimeResult({ bib, first, last, gender: 'F', age: 12, seconds, division: 'ytp', ...extra })
    }

    function renderYtp(page: string, results: TimeResult[], csv = '') {
        routeFetch({
            '/results': makeResultsResponse({ '3K': results }),
            'ytp-standings.csv': () => new Response(csv, { status: 200 }),
        })
        renderAt(`/${page}/test-race`, `/${page}/:slug/:year?`, <YTP page={page} />)
    }

    it('does not give awards to people who dropped out', async () => {
        renderYtp('ytp-awards', [youth('1', 'Kid', 'Runner', 900), youth('2', 'Dee', 'Out', 1000000, { type: 3 })])

        expect((await screen.findAllByText('Kid Runner')).length).toBeGreaterThan(0)
        expect(screen.queryByText('Dee Out')).not.toBeInTheDocument()
    })

    it('keeps the whole name of someone from earlier standings, and lists them once', async () => {
        const csv = [
            'First,Last,Category,Highest Score,Tiger Score,Seward Score',
            'Kid,Runner,YTP Female 11-12,90,80,90',
            'Ana,De La Cruz,YTP Female 11-12,70,60,70',
        ].join('\r\n')
        renderYtp('ytp-series', [youth('1', 'Kid', 'Runner', 900)], csv)

        const before = (await screen.findAllByText('Ana De La Cruz')).length
        // changing what's shown draws the table again
        for (const box of screen.getAllByRole('checkbox')) {
            await userEvent.click(box)
            await userEvent.click(box)
        }
        expect(screen.getAllByText('Ana De La Cruz')).toHaveLength(before)
        expect(screen.queryByText('Ana De')).not.toBeInTheDocument()
    })
})

describe('YTP page', () => {
    function ytpResults() {
        return {
            '5K': [
                makeTimeResult({ bib: '1', first: 'Fay', last: 'Young', gender: 'F', age: 10, seconds: 1200, ranking: 1, gender_ranking: 1, age_ranking: 1, division: 'ytp' }),
                makeTimeResult({ bib: '2', first: 'Max', last: 'Young', gender: 'M', age: 14, seconds: 1100, ranking: 1, gender_ranking: 1, age_ranking: 1, division: 'ytp' }),
                makeTimeResult({ bib: '3', first: 'Adult', last: 'Runner', gender: 'M', age: 40, division: '' }),
            ],
        }
    }

    it.each([
        ['ytp-awards', 'PNTF Youth Trail Championship / YTP Race Awards'],
        ['pntf-youth', 'PNTF Youth Trail Championship Results'],
    ])('renders the %s variant', async (page, title) => {
        routeFetch({ '/results': makeResultsResponse(ytpResults()) })
        renderAt(`/${page}/test-race`, `/${page}/:slug/:year?`, <YTP page={page} />)

        expect(await screen.findByText(title, { exact: false })).toBeInTheDocument()
        expect(screen.getAllByText('Fay Young').length).toBeGreaterThan(0)
        expect(screen.queryByText('Adult Runner')).not.toBeInTheDocument()
    })

    it('groups awards by gender and youth age group', async () => {
        routeFetch({ '/results': makeResultsResponse(ytpResults()) })
        renderAt('/ytp-awards/test-race', '/ytp-awards/:slug/:year?', <YTP page="ytp-awards" />)

        expect(await screen.findByText('Female Overall')).toBeInTheDocument()
        expect(screen.getByText('Male Overall')).toBeInTheDocument()
        expect(screen.getByText('Female 9-10')).toBeInTheDocument()
        expect(screen.getByText('Male 13-14')).toBeInTheDocument()
    })

    it('loads previous standings for the series page', async () => {
        const fetch = routeFetch({
            '/results': makeResultsResponse(ytpResults()),
            'ytp-standings.csv': () => new Response('First,Last,Category,Highest Score\nFay,Young,YTP Female 9-10,50', { status: 200 }),
        })
        renderAt('/ytp-series/test-race', '/ytp-series/:slug/:year?', <YTP page="ytp-series" />)

        expect(await screen.findByText('YTP Series')).toBeInTheDocument()
        await waitFor(() => expect(fetch.mock.calls.map(c => c[0])).toContain('https://downloads.chronokeep.com/test-race/2020/5K/ytp-standings.csv'))
    })

    it('shows gender results while limited to completions and the top 3', async () => {
        routeFetch({
            '/results': makeResultsResponse(ytpResults()),
            'ytp-standings.csv': () => new Response('First,Last,Category,Highest Score\nFay,Young,YTP Female 9-10,50', { status: 200 }),
        })
        renderAt('/ytp-series/test-race', '/ytp-series/:slug/:year?', <YTP page="ytp-series" />)
        const limit = await screen.findByLabelText('Limit Display to Completions & Top 3')
        const gender = screen.getByLabelText('Display Gender Results')
        expect(gender).not.toBeChecked()
        expect(gender).toBeEnabled()

        await userEvent.click(limit)

        expect(limit).toBeChecked()
        expect(gender).toBeChecked()
        expect(gender).toBeDisabled()
    })

    it('says when there are no youth results', async () => {
        routeFetch({ '/results': makeResultsResponse({ '5K': [makeTimeResult({ division: '' })] }) })
        renderAt('/ytp-awards/test-race', '/ytp-awards/:slug/:year?', <YTP page="ytp-awards" />)
        expect(await screen.findByText('No results to display.')).toBeInTheDocument()
    })
})

describe('bug fixes', () => {
    it('shows the only bib on the status page', async () => {
        routeFetch({ '/results': makeResultsResponse({ '5K': [makeTimeResult({ bib: '7', finish: true })] }) })
        renderAt('/results/test-race/status', '/results/:slug/:year?/status', <Status />)

        await screen.findByText('Finished')
        const cell = screen.getAllByText('7').find(el => el.classList.contains('status-col'))!
        expect(cell).toHaveClass('status-2')
    })

    it('counts a gender of "Female" as a woman for teams', async () => {
        const member = (bib: string, gender: string, ranking: number) =>
            makeTimeResult({ bib, first: `Runner${bib}`, last: 'Team A', gender, ranking, division: 'Team A' })
        routeFetch({
            '/results': makeResultsResponse({
                '5K': [member('1', 'Female', 1), member('2', 'Female', 2), member('3', 'Male', 3), member('4', 'Male', 4)],
            }),
        })
        renderAt('/team-results/test-race', '/team-results/:slug/:year?', <TeamResults />)

        await screen.findByText('Team Rankings')
        expect(tableRows(screen.getByRole('table')).map(r => r.slice(0, 3))).toEqual([['1', 'Team A', '10']])
    })

    it('puts a gender of "Female" in the female YTP awards', async () => {
        routeFetch({
            '/results': makeResultsResponse({
                '5K': [makeTimeResult({ first: 'Fay', last: 'Young', gender: 'Female', age: 10, division: 'ytp' })],
            }),
        })
        renderAt('/ytp-awards/test-race', '/ytp-awards/:slug/:year?', <YTP page="ytp-awards" />)

        expect(await screen.findByText('Female Overall')).toBeInTheDocument()
        expect(screen.queryByText('Non-Binary Overall')).not.toBeInTheDocument()
    })
})

describe('more bug fixes', () => {
    const inBoth = (first: string, half: Partial<TimeResult>, full: Partial<TimeResult>) => ({
        half: makeTimeResult({ first, last: 'Double', bib: first, person_id: first, division: 'The Double', distance: 'Half', ...half }),
        full: makeTimeResult({ first, last: 'Double', bib: first, person_id: first, division: 'the-double', distance: 'Full', ...full }),
    })

    function renderDouble(people: ReturnType<typeof inBoth>[]) {
        renderResults(makeResultsResponse({ 'Half': people.map(x => x.half), 'Full': people.map(x => x.full) }))
    }

    async function doubleRows() {
        await screen.findByText('Test Race Results')
        return tableRows(within(document.getElementById('The Double')!).getByRole('table'))
    }

    it('adds the thousandths of The Double up to a whole second', async () => {
        const half = { seconds: 100, milliseconds: 500, chip_seconds: 100, chip_milliseconds: 500 }
        const full = { seconds: 200, milliseconds: 500, chip_seconds: 200, chip_milliseconds: 500 }
        renderDouble([inBoth('Ann', half, full)])

        expect((await doubleRows())[0][9]).toBe('05:01.0')
    })

    it("doesn't give someone who dropped out of one race a place in The Double", async () => {
        renderDouble([
            inBoth('Ann', { seconds: 100, chip_seconds: 100 }, { seconds: 1000000, chip_seconds: 1000000, type: 30 }),
            inBoth('Bea', { seconds: 200, chip_seconds: 200 }, { seconds: 300, chip_seconds: 300 }),
        ])

        const rows = await doubleRows()
        expect(rows.map(row => [row[0], row[1], row[9]])).toEqual([['1', 'Bea Double', '08:20.0'], ['', 'Ann Double', '']])
    })

    it("doesn't show people who are anonymous in The Double", async () => {
        renderDouble([
            inBoth('Ann', { seconds: 100, chip_seconds: 100, anonymous: true }, { seconds: 200, chip_seconds: 200, anonymous: true }),
            inBoth('Bea', { seconds: 200, chip_seconds: 200 }, { seconds: 300, chip_seconds: 300 }),
        ])

        expect((await doubleRows()).map(row => row[1])).toEqual(['Bea Double'])
    })

    it("shows a team's anonymous members by bib", async () => {
        const member = (bib: string, gender: string, anonymous: boolean) => makeTimeResult({ bib, person_id: bib, first: `Runner${bib}`, last: 'Team', gender, ranking: Number(bib), division: 'Team A', seconds: 100, anonymous })
        routeFetch({ '/results': makeResultsResponse({ '5K': [member('1', 'F', true), member('2', 'F', false), member('3', 'M', true), member('4', 'M', false)] }) })
        renderAt('/team-results/test-race', '/team-results/:slug/:year?', <TeamResults />)

        const row = tableRows(await screen.findByRole('table'))[0]
        expect(row[3]).toContain('Bib 1 - 1')
        expect(row[4]).toContain('Runner2 Team - 2')
        expect(row[5]).toContain('Bib 3 - 3')
        expect(screen.queryByText(/Runner1/)).not.toBeInTheDocument()
    })

    it.each(['abc', '2.5', '-1', ''])('uses three awards when the address asks for "%s"', async count => {
        routeFetch({ '/results': makeResultsResponse({ '5K': ['1', '2', '3', '4'].map(bib => makeTimeResult({ bib, person_id: bib, first: `Runner${bib}`, last: 'Fast', ranking: Number(bib) })) }) })
        renderAt(`/awards/test-race?ov=${count}&ag=${count}`, '/awards/:slug/:year?', <Awards />)

        await screen.findByText('2020 Test Race Awards')
        expect(screen.getByLabelText('Number of Overall Awards')).toHaveValue('3')
        expect(screen.getByLabelText('Number of Age Group Awards')).toHaveValue('3')
        expect(screen.getByTestId('location')).toHaveTextContent('ov=3&ag=3')
        expect(tableRows(screen.getAllByRole('table')[0]).filter(row => row.join().includes('Fast'))).toHaveLength(3)
    })

    it('leaves the gender place of a backyard ultra blank when there is none', async () => {
        renderResults(makeResultsResponse({ 'Backyard': [
            makeTimeResult({ bib: '1', first: 'Ann', last: 'Laps', segment: 'Hour 1', seconds: 1800, chip_seconds: 1790, ranking: 1, age_ranking: 4, gender_ranking: -1 }),
        ] }, { event: makeEvent({ type: 'backyardultra' }) }))

        const row = tableRows(await screen.findByRole('table'))[0]
        expect(row[4]).toBe('4')
        expect(row[6]).toBe('')
    })
})

describe('someone who did not give a gender', () => {
    it('has no gender or age group place, also after the results are searched', async () => {
        renderResults(makeResultsResponse({ '5K': [
            makeTimeResult({ bib: '1', first: 'Ann', gender: 'Not Specified', ranking: 1, gender_ranking: 7, age_ranking: 8, seconds: 100 }),
            makeTimeResult({ bib: '2', first: 'Bea', gender: 'Woman', ranking: 2, gender_ranking: 1, age_ranking: 1, seconds: 105 }),
        ] }))
        await screen.findByText('Ann Doe')
        const before = tableRows(screen.getByRole('table'))
        expect(before[0]).not.toContain('7')
        expect(before[0]).not.toContain('8')

        await userEvent.type(screen.getByPlaceholderText('Search'), 'ann')

        await waitFor(() => expect(tableRows(screen.getByRole('table')).length).toBe(1))
        expect(tableRows(screen.getByRole('table'))[0]).toEqual(before[0])
    })
})
