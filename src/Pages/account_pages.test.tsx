import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { makeEvent, makeYear, renderAt, routeFetch, labelProblems } from '../test/pages'
import { Participant } from '../Interfaces/types'

const tokens = { access_token: 'access', refresh_token: 'refresh' }

// The auth service reads localStorage at import, so each test gets fresh modules.
beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
    localStorage.setItem('currentUser', JSON.stringify(tokens))
})

function makeParticipant(overrides: Partial<Participant> = {}): Participant {
    return {
        id: '1',
        bib: '100',
        first: 'Jane',
        last: 'Doe',
        birthdate: '1990-01-01',
        gender: 'F',
        age_group: '30-39',
        distance: '5K',
        anonymous: false,
        sms_enabled: false,
        mobile: '',
        apparel: '',
        ...overrides,
    }
}

describe('Account page', () => {
    function me(type: string, access: { [service: string]: string } | null = { results: 'free' }) {
        return { id: 1, name: 'Me', email: 'me@example.com', type, locked: false, access }
    }

    function serviceResponse(type: string, extra: Record<string, unknown> = {}) {
        return {
            account: { name: 'Me', email: 'me@example.com', type },
            keys: [
                { name: 'Main', value: 'key-1', type: 'read', allowed_hosts: '', valid_until: null },
                { name: 'Other', value: 'key-2', type: 'write', allowed_hosts: '', valid_until: null },
            ],
            events: [],
            linked: [],
            ...extra,
        }
    }

    function others() {
        return [
            { id: 2, name: 'Zed', email: 'zed@example.com', type: 'user', locked: true, access: { remote: 'paid' } },
            me('admin', null),
            { id: 3, name: 'Amy', email: 'amy@example.com', type: 'user', locked: false, access: { results: 'registration' } },
        ]
    }

    async function renderAccount(path = '/account') {
        const { default: Account } = await import('./Account')
        renderAt(path, '/account/:section?', <Account />)
    }

    function menu() {
        return within(screen.getByRole('navigation', { name: 'Account' })).getAllByRole('link').map(l => l.textContent)
    }

    it('opens the first API the account can use, with a menu of what it can see', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount()

        expect(await screen.findByText('Keys')).toBeInTheDocument()
        // events and registration sit above results, so results and remote are next to each other
        expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results'])
        expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByRole('img', { name: 'delete key key-1' })).toBeInTheDocument()
        expect(document.title).toBe('Chronokeep - Account')
    })

    it('opens the profile for an account without any API', async () => {
        const fetch = routeFetch({ 'https://accounts.test/account': { account: me('user', null) } })
        await renderAccount()

        expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
        expect(menu()).toEqual(['Profile'])
        // nothing it can't use is asked for
        expect(fetch.mock.calls.map(c => c[0])).toEqual(['https://accounts.test/account'])
    })

    it('shows every API and the account list to admins', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('admin', null) },
            'https://api.test/account': serviceResponse('admin'),
            'https://remote.test/account': serviceResponse('admin'),
        })
        await renderAccount()

        expect(await screen.findByText('Keys')).toBeInTheDocument()
        expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results', 'Remote', 'Accounts'])
    })

    it('shows only the accounts linked to a paid account in its accounts section', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'paid' }) },
            'https://api.test/account': serviceResponse('paid', { linked: [{ name: 'Pal', email: 'pal@example.com', type: 'registration' }] }),
        })
        await renderAccount('/account/accounts')

        const table = await screen.findByRole('table', { name: 'Accounts' })
        expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results', 'Accounts'])
        const rows = within(table).getAllByRole('row')
        expect(rows).toHaveLength(2)
        expect(within(rows[1]).getAllByRole('cell').map(c => c.textContent).slice(0, 3)).toEqual(['Palpal@example.com', 'Registration', 'No access'])
        // it's marked as linked to you, and can only be unlinked
        expect(within(rows[1]).getAllByRole('button').map(b => within(b).getByRole('img').getAttribute('aria-label'))).toEqual(['unlink pal@example.com'])
        expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/all')).toBe(false)
    })

    // the response from r/event/years, an event and its years for each given
    function withYears(...found: { event: ReturnType<typeof makeEvent>, years: ReturnType<typeof makeYear>[] }[]) {
        return { events: found }
    }

    it('shows every year of the events in their own section', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            'https://api.test/r/event/years': withYears(
                { event: makeEvent({ name: 'My Race', slug: 'my-race' }), years: [makeYear({ year: '2020' }), makeYear({ year: '2021', date_time: '2021-06-05T08:00:00Z' })] },
                { event: makeEvent({ name: 'New Race', slug: 'new-race' }), years: [] },
            ),
        })
        await renderAccount('/account/registration')

        const card = (await screen.findByRole('heading', { name: 'Registration' })).closest('.card') as HTMLElement
        // newest first, and an event without any years goes last, by its name alone
        expect(within(card).getAllByRole('link').map(l => l.firstChild?.textContent)).toEqual(['2021 My Race', '2020 My Race', 'New Race'])
        expect(within(card).getByRole('link', { name: /2021 My Race/ })).toHaveAttribute('href', '/checkin/my-race/2021')
        expect(within(card).getByRole('link', { name: /New Race/ })).toHaveAttribute('href', '/checkin/new-race')
        expect(screen.queryByText('Keys')).not.toBeInTheDocument()
        expect(JSON.parse(fetch.mock.calls.find(c => c[0] === 'https://api.test/r/event/years')![1]!.body as string)).toEqual({})
    })

    it('lists 15 events at a time, newest first, and searches them by name', async () => {
        // event 1 is the oldest, event 20 the newest
        const events = Array.from({ length: 20 }, (_, i) => ({
            event: makeEvent({ name: `Race ${i + 1}`, slug: `race-${i + 1}` }),
            years: [makeYear({ year: '2024', date_time: `2024-01-${`${i + 1}`.padStart(2, '0')}T08:00:00Z` })],
        }))
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            'https://api.test/r/event/years': withYears(...events),
        })
        await renderAccount('/account/registration')

        const card = (await screen.findByRole('heading', { name: 'Registration' })).closest('.card') as HTMLElement
        const names = () => within(card).queryAllByRole('link').map(l => l.firstChild?.textContent)
        expect(names()).toHaveLength(15)
        expect(names()[0]).toBe('2024 Race 20')
        expect(within(card).getByRole('link', { name: /Race 20/ })).toHaveAttribute('href', '/checkin/race-20/2024')
        await userEvent.click(within(card).getByRole('button', { name: '2' }))
        expect(names()).toEqual(['2024 Race 5', '2024 Race 4', '2024 Race 3', '2024 Race 2', '2024 Race 1'])

        // a search starts back on the first page
        await userEvent.type(within(card).getByRole('searchbox', { name: 'Search events' }), 'race 1')
        expect(names()).toEqual(['2024 Race 19', '2024 Race 18', '2024 Race 17', '2024 Race 16', '2024 Race 15', '2024 Race 14', '2024 Race 13', '2024 Race 12', '2024 Race 11', '2024 Race 10', '2024 Race 1'])
        expect(within(card).queryByRole('navigation', { name: 'Event pages' })).toBeNull()
        await userEvent.type(within(card).getByRole('searchbox', { name: 'Search events' }), 'x')
        expect(within(card).getByText('No events match your search.')).toBeInTheDocument()
    })

    describe('events', () => {
        const years = [
            makeYear({ year: '2020', date_time: '2020-06-01T15:00:00Z', days_allowed: 0, ranking_type: 'gun' }),
            makeYear({ year: '2021', date_time: '2021-06-05T15:00:00Z', days_allowed: 1, ranking_type: 'chip' }),
        ]
        const event = makeEvent({ name: 'My Race', slug: 'my-race', recent_time: '2021-06-05T15:00:00Z' })

        function eventRoutes(extra: Record<string, unknown> = {}) {
            return routeFetch({
                'https://accounts.test/account': { account: me('user') },
                'https://api.test/account': serviceResponse('free'),
                'https://api.test/r/event/years': withYears({ event, years }),
                'https://api.test/r/event/update': (_: string, init?: RequestInit) => new Response(JSON.stringify({
                    event: { ...makeEvent({ slug: 'my-race' }), ...(JSON.parse(init!.body as string) as { event: object }).event, recent_time: null },
                }), { status: 200 }),
                'https://api.test/r/event-year/update': { event: makeEvent({ slug: 'my-race' }), event_year: years[0] },
                ...extra,
            })
        }

        async function openEvent(name = '2021 My Race') {
            await renderAccount('/account/events')
            const card = (await screen.findByRole('heading', { name: 'Events' })).closest('.card') as HTMLElement
            await userEvent.click(within(card).getByRole('button', { name: new RegExp(name) }))
            // the title is the year and the name
            return screen.getByRole('dialog', { name: name })
        }

        function body(fetch: ReturnType<typeof routeFetch>, path: string) {
            const call = fetch.mock.calls.find(c => c[0] === `https://api.test/${path}`)
            return call === undefined ? undefined : JSON.parse(call[1]!.body as string) as unknown
        }

        it('opens a year of an event from the list with its details', async () => {
            const fetch = eventRoutes()
            const dialog = await openEvent()

            expect(within(dialog).getByLabelText('Name')).toHaveValue('My Race')
            expect(within(dialog).getByLabelText('Slug')).toBeDisabled()
            expect(within(dialog).getByLabelText('Type')).toHaveValue('distance')
            expect(within(dialog).getByLabelText('Ranking')).toHaveValue('chip')
            expect(within(dialog).getByLabelText('Days Allowed')).toHaveValue(1)
            expect(within(dialog).queryByLabelText('Year')).toBeNull()
            expect(labelProblems()).toEqual([])
            // everything it needs came with the list
            expect(fetch.mock.calls.some(c => c[0] === 'https://api.test/r/event-year')).toBe(false)
        })

        it('keeps the seconds of the date when only something else about the year is changed', async () => {
            const fetch = eventRoutes({
                'https://api.test/r/event/years': withYears({ event, years: [makeYear({ year: '2020', date_time: '2020-06-01T15:00:30Z' })] }),
            })
            const dialog = await openEvent('2020 My Race')

            await userEvent.clear(within(dialog).getByLabelText('Days Allowed'))
            await userEvent.type(within(dialog).getByLabelText('Days Allowed'), '2')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

            await waitFor(() => expect(body(fetch, 'r/event-year/update')).toMatchObject({
                event_year: { year: '2020', date_time: '2020-06-01T15:00:30.000Z', days_allowed: 2 },
            }))
        })

        it('saves the event and the year, and shows the new name on every year in the list', async () => {
            const fetch = eventRoutes()
            const dialog = await openEvent('2020 My Race')

            await userEvent.clear(within(dialog).getByLabelText('Name'))
            await userEvent.type(within(dialog).getByLabelText('Name'), "Mom's Race")
            await userEvent.click(within(dialog).getByLabelText('Restricted'))
            await userEvent.clear(within(dialog).getByLabelText('Days Allowed'))
            await userEvent.type(within(dialog).getByLabelText('Days Allowed'), '2')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(body(fetch, 'r/event/update')).toEqual({ event: { ...event, name: "Mom's Race", access_restricted: true } })
            // the year's time goes back as it came, since it wasn't changed
            expect(body(fetch, 'r/event-year/update')).toEqual({
                slug: 'my-race',
                event_year: { year: '2020', date_time: '2020-06-01T15:00:00.000Z', days_allowed: 2, ranking_type: 'gun' },
            })
            expect(screen.getByRole('button', { name: /2021 Mom's Race/ })).toBeInTheDocument()
            expect(screen.getByRole('button', { name: /2020 Mom's Race/ })).toBeInTheDocument()

            // the year that changed opens with what was saved, the other as it was
            await userEvent.click(screen.getByRole('button', { name: /2020 Mom's Race/ }))
            expect(within(screen.getByRole('dialog', { name: "2020 Mom's Race" })).getByLabelText('Days Allowed')).toHaveValue(2)
            await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
            await userEvent.click(screen.getByRole('button', { name: /2021 Mom's Race/ }))
            expect(within(screen.getByRole('dialog', { name: "2021 Mom's Race" })).getByLabelText('Days Allowed')).toHaveValue(1)
        })

        it('only saves what was changed', async () => {
            const fetch = eventRoutes()
            const dialog = await openEvent()

            await userEvent.selectOptions(within(dialog).getByLabelText('Ranking'), 'gun')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
            expect(body(fetch, 'r/event/update')).toBeUndefined()
            expect(body(fetch, 'r/event-year/update')).toEqual({
                slug: 'my-race',
                event_year: { year: '2021', date_time: '2021-06-05T15:00:00.000Z', days_allowed: 1, ranking_type: 'gun' },
            })
        })

        it('checks the name before saving and shows what the API says is wrong', async () => {
            const fetch = eventRoutes({
                'https://api.test/r/event/update': () => new Response(JSON.stringify({ message: 'Validation Error' }), { status: 400 }),
            })
            const dialog = await openEvent()

            await userEvent.type(within(dialog).getByLabelText('Name'), '!')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
            expect(await within(dialog).findByText("Only letters, numbers, spaces, ', / and & are allowed")).toBeInTheDocument()
            expect(body(fetch, 'r/event/update')).toBeUndefined()

            await userEvent.clear(within(dialog).getByLabelText('Name'))
            await userEvent.type(within(dialog).getByLabelText('Name'), 'Other Race')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
            expect(await within(dialog).findByText('Validation Error')).toBeInTheDocument()
            // Cancel closes it without changing the list
            await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
            expect(screen.queryByRole('dialog')).toBeNull()
            expect(screen.getByRole('button', { name: /2021 My Race/ })).toBeInTheDocument()
        })

        it('says when an event has no years', async () => {
            eventRoutes({ 'https://api.test/r/event/years': withYears({ event, years: [] }) })
            const dialog = await openEvent('My Race')

            expect(within(dialog).getByText("This event doesn't have any years yet.")).toBeInTheDocument()
            expect(within(dialog).queryByLabelText('Days Allowed')).toBeNull()
        })
    })

    it('says when there are no events', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            'https://api.test/r/event/years': withYears(),
        })
        await renderAccount('/account/registration')

        expect(await screen.findByText('No events yet.')).toBeInTheDocument()
    })

    it('switches sections from the menu', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'free', remote: 'free' }) },
            'https://api.test/account': serviceResponse('free'),
            'https://api.test/r/event/years': withYears({ event: makeEvent({ name: 'My Race', slug: 'my-race' }), years: [makeYear()] }),
            'https://remote.test/account': serviceResponse('free', { keys: null }),
        })
        await renderAccount()

        expect(await screen.findByText('Keys')).toBeInTheDocument()
        await userEvent.click(screen.getByRole('link', { name: 'Registration' }))
        expect(await screen.findByRole('heading', { name: 'Registration' })).toBeInTheDocument()
        await userEvent.click(screen.getByRole('link', { name: 'Remote' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/account/remote')
        await waitFor(() => expect(screen.queryByRole('heading', { name: 'Registration' })).not.toBeInTheDocument())
        // remote has no keys yet, but there's still somewhere to add one
        expect(await screen.findByText('Keys')).toBeInTheDocument()
        await userEvent.click(screen.getByRole('link', { name: 'Profile' }))
        expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
    })

    it('goes back to the start for a section the account cannot see', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount('/account/accounts')

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/account$/))
        expect(await screen.findByText('Keys')).toBeInTheDocument()
    })

    it.each(['profile', 'results', 'accounts'])('connects every form label to its input on %s, with no repeated ids', async (section) => {
        routeFetch({
            'https://accounts.test/account/all': { accounts: others() },
            'https://accounts.test/account': { account: me('admin', null) },
            'https://api.test/account': serviceResponse('admin', { linked: [{ name: 'Pal', email: 'pal@example.com', type: 'registration' }] }),
        })
        await renderAccount(`/account/${section}`)

        await screen.findAllByText(section === 'profile' ? 'Profile' : section === 'results' ? 'Keys' : 'Amy')
        expect(labelProblems()).toEqual([])
    })

    it('only shows registration accounts their events to check people in, with no menu', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'registration' }) },
            'https://api.test/account': serviceResponse('registration'),
            'https://api.test/r/event/years': withYears({ event: makeEvent({ name: 'Their Race', slug: 'their-race' }), years: [makeYear({ year: '2022' })] }),
        })
        await renderAccount()

        const card = (await screen.findByRole('heading', { name: 'Registration' })).closest('.card') as HTMLElement
        expect(within(card).getByRole('link', { name: /2022 Their Race/ })).toHaveAttribute('href', '/checkin/their-race/2022')
        expect(screen.queryByRole('navigation', { name: 'Account' })).not.toBeInTheDocument()
        expect(screen.queryByText('Keys')).not.toBeInTheDocument()
        expect(screen.queryByText('Profile')).not.toBeInTheDocument()
    })

    it.each(['profile', 'results', 'accounts'])('sends registration accounts from %s to registration', async section => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'registration' }) },
            'https://api.test/account': serviceResponse('registration'),
            'https://api.test/r/event/years': withYears(),
        })
        await renderAccount(`/account/${section}`)

        expect(await screen.findByText('No events yet.')).toBeInTheDocument()
        expect(screen.getByTestId('location')).toHaveTextContent(/^\/account$/)
        expect(screen.queryByRole('navigation', { name: 'Account' })).not.toBeInTheDocument()
    })

    it('shows each key in its own row above its settings, and copies it when clicked', async () => {
        const writeText = vi.fn(() => Promise.resolve())
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount()

        const table = await screen.findByRole('table', { name: 'Keys' })
        const rows = within(table).getAllByRole('row').map(r => within(r).queryAllByRole('cell').map(c => c.textContent))
        expect(rows.slice(1, 3)).toEqual([['key-2'], ['Other', 'Write', 'Any', 'Never', '']])
        const copy = within(table).getByRole('button', { name: 'copy key key-1' })
        await userEvent.click(copy)

        expect(writeText).toHaveBeenCalledWith('key-1')
        expect(await within(table).findByText('Copied')).toBeInTheDocument()
    })

    it('turns edit into save and delete into cancel while a key is edited, and cancel puts it back', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount()

        await userEvent.click(await screen.findByRole('button', { name: 'edit key key-1' }))
        expect(screen.queryByRole('button', { name: 'edit key key-1' })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'delete key key-1' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'save key key-1' })).toBeInTheDocument()
        await userEvent.clear(screen.getByLabelText('Name', { selector: '#namekey-1' }))
        await userEvent.type(screen.getByLabelText('Name', { selector: '#namekey-1' }), 'Changed')
        await userEvent.click(screen.getByRole('button', { name: 'cancel editing key key-1' }))

        expect(screen.getByText('Main')).toBeInTheDocument()
        expect(screen.queryByText('Changed')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'delete key key-1' })).toBeInTheDocument()
        expect(fetch.mock.calls.some(c => c[0].endsWith('/key/update'))).toBe(false)
    })

    it('deletes a key after confirming', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            '/key/delete': {},
        })
        await renderAccount()

        await userEvent.click(await screen.findByRole('img', { name: 'delete key key-1' }))
        expect(screen.getByText('Deletion of this key is permanent.').closest('.modal')).toHaveClass('show')
        await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

        await waitFor(() => expect(screen.queryByRole('img', { name: 'delete key key-1' })).not.toBeInTheDocument())
        expect(screen.getByRole('img', { name: 'delete key key-2' })).toBeInTheDocument()
        const call = fetch.mock.calls.find(c => c[0].endsWith('/key/delete'))!
        expect(call[0]).toBe('https://api.test/key/delete')
        expect(JSON.parse(call[1]!.body as string)).toEqual({ key: 'key-1' })
    })

    it.each([
        ['results', 'https://api.test'],
        ['remote', 'https://remote.test'],
    ])('keeps the key and says why when %s could not delete it', async (service, url) => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'paid', remote: 'paid' }) },
            'https://api.test/account': serviceResponse('paid'),
            'https://remote.test/account': serviceResponse('paid'),
            [`${url}/key/delete`]: () => new Response(JSON.stringify({ message: 'Key In Use' }), { status: 500 }),
        })
        await renderAccount(`/account/${service}`)

        await userEvent.click(await screen.findByRole('img', { name: 'delete key key-1' }))
        await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

        expect(await screen.findByText('Key In Use')).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'delete key key-1' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: 'delete key key-2' })).toBeInTheDocument()
        expect(screen.getByText('Deletion of this key is permanent.').closest('.modal')).not.toHaveClass('show')

        // the message goes away when trying again
        await userEvent.click(screen.getByRole('img', { name: 'delete key key-1' }))
        expect(screen.queryByText('Key In Use')).not.toBeInTheDocument()
    })

    it('keeps the key when the delete is cancelled', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount()

        await userEvent.click(await screen.findByRole('img', { name: 'delete key key-1' }))
        const modal = screen.getByText('Deletion of this key is permanent.').closest('.modal') as HTMLElement
        await userEvent.click(within(modal).getByRole('button', { name: 'Cancel' }))

        expect(modal).not.toHaveClass('show')
        expect(screen.getByRole('img', { name: 'delete key key-1' })).toBeInTheDocument()
        expect(fetch.mock.calls.some(c => c[0].endsWith('/key/delete'))).toBe(false)
    })

    it.each([
        ['the accounts API', 'https://accounts.test/account'],
        ['results', 'https://api.test/account'],
    ])('sends the user to the login when %s rejects the token', async (_name, url) => {
        localStorage.setItem('currentUser', JSON.stringify({ access_token: 'a', refresh_token: '' }))
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            [url]: () => new Response(JSON.stringify({ message: 'expired' }), { status: 401 }),
        })
        await renderAccount()

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
    })

    describe('when remote is not working', () => {
        const rejected = () => new Response(JSON.stringify({ message: 'Unauthorized Token' }), { status: 401 })
        const newTokens = { access_token: 'new-access', refresh_token: 'new-refresh' }

        function routes(remote: unknown) {
            return {
                'https://accounts.test/account/refresh': newTokens,
                'https://accounts.test/account': { account: me('user', { results: 'free', remote: 'free' }) },
                'https://api.test/account': serviceResponse('free'),
                'https://remote.test/account': remote,
            }
        }

        function remembered() {
            return JSON.parse(localStorage.getItem('features') ?? '{}') as { [feature: string]: { working: boolean, checked: number } }
        }

        it('hides remote without logging out, and remembers it', async () => {
            const fetch = routeFetch(routes(rejected))
            await renderAccount()

            expect(await screen.findByText('Keys')).toBeInTheDocument()
            await waitFor(() => expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results']))
            expect(remembered().remote.working).toBe(false)
            expect(screen.getByTestId('location')).toHaveTextContent(/^\/account$/)
            expect(localStorage.getItem('currentUser')).not.toBeNull()
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/logout'))).toBe(false)
        })

        it('leaves the remote section without logging out when it fails there', async () => {
            routeFetch(routes(rejected))
            await renderAccount('/account/remote')

            await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/account$/))
            expect(await screen.findByText('Keys')).toBeInTheDocument()
            expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results'])
            expect(localStorage.getItem('currentUser')).not.toBeNull()
        })

        it('does not try remote again until it is due', async () => {
            localStorage.setItem('features', JSON.stringify({ remote: { working: false, checked: Date.now() } }))
            const fetch = routeFetch(routes(rejected))
            await renderAccount()

            expect(await screen.findByText('Keys')).toBeInTheDocument()
            expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results'])
            expect(fetch.mock.calls.some(c => c[0].startsWith('https://remote.test'))).toBe(false)
        })

        it('shows remote again once a later check works', async () => {
            localStorage.setItem('features', JSON.stringify({ remote: { working: false, checked: Date.now() - 1000 * 60 * 61 } }))
            routeFetch(routes(serviceResponse('free')))
            await renderAccount()

            expect(await screen.findByText('Keys')).toBeInTheDocument()
            await waitFor(() => expect(menu()).toEqual(['Profile', 'Events', 'Registration', 'Results', 'Remote']))
            expect(remembered().remote.working).toBe(true)
        })
    })

    describe('profile', () => {
        it('edits the name from one button, leaving the email as text for accounts that are not admins', async () => {
            const fetch = routeFetch({
                'https://accounts.test/account/update': { account: { name: 'New Name', email: 'me@example.com', type: 'user' } },
                'https://accounts.test/account': { account: me('user', null) },
            })
            await renderAccount('/account/profile')

            const card = (await screen.findByRole('heading', { name: 'Profile' })).closest('.card') as HTMLElement
            // values are text, not boxes, until they're edited, and there's no password to show
            expect(within(card).queryByRole('textbox')).not.toBeInTheDocument()
            expect(within(card).getByText('Me')).toBeInTheDocument()
            expect(within(card).getByText('me@example.com')).toBeInTheDocument()
            expect(within(card).queryByText('Password')).not.toBeInTheDocument()
            expect(within(card).getByRole('button', { name: 'Change Password' })).toBeInTheDocument()

            await userEvent.click(within(card).getByRole('button', { name: 'edit profile' }))
            expect(within(card).queryByRole('button', { name: 'edit profile' })).not.toBeInTheDocument()
            expect(within(card).queryByRole('button', { name: 'Change Password' })).not.toBeInTheDocument()
            // only admins can change an email
            expect(screen.queryByLabelText('Email')).toBeNull()
            expect(within(card).getByText('me@example.com')).toBeInTheDocument()
            expect(labelProblems()).toEqual([])
            await userEvent.clear(screen.getByLabelText('Name'))
            await userEvent.type(screen.getByLabelText('Name'), 'Typo')
            // the confirm box for email changes has its own Cancel
            await userEvent.click(within(card.querySelector('form')!).getByRole('button', { name: 'Cancel' }))
            expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
            expect(within(card).getByText('Me')).toBeInTheDocument()

            // the box starts with the name again, not what was typed before cancelling
            await userEvent.click(within(card).getByRole('button', { name: 'edit profile' }))
            expect(screen.getByLabelText('Name')).toHaveValue('Me')
            await userEvent.clear(screen.getByLabelText('Name'))
            await userEvent.type(screen.getByLabelText('Name'), 'New Name')
            await userEvent.click(within(card).getByRole('button', { name: 'Save' }))
            await waitFor(() => expect(within(card).getByRole('button', { name: 'edit profile' })).toBeInTheDocument())
            expect(within(card).getByText('New Name')).toBeInTheDocument()
            expect(fetch.mock.calls.filter(c => c[0] === 'https://accounts.test/account/update')).toHaveLength(1)
            // only the name changed, so nobody is asked about logging out
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/email')).toBe(false)
        })

        it('asks admins before changing the email, and says why it failed', async () => {
            const fetch = routeFetch({
                'https://accounts.test/account/email': () => new Response(JSON.stringify({ message: 'Email In Use' }), { status: 400 }),
                'https://accounts.test/account': { account: me('admin', null) },
                'https://accounts.test/account/all': { accounts: others() },
            })
            await renderAccount('/account/profile')

            const card = (await screen.findByRole('heading', { name: 'Profile' })).closest('.card') as HTMLElement
            await userEvent.click(within(card).getByRole('button', { name: 'edit profile' }))
            await userEvent.clear(screen.getByLabelText('Email'))
            await userEvent.type(screen.getByLabelText('Email'), 'new@example.com')
            await userEvent.click(within(card).getByRole('button', { name: 'Save' }))
            expect(await screen.findByText('Changing your email will log you out. Please confirm this action.')).toBeInTheDocument()
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/email')).toBe(false)

            // the button is on the page before its dialog opens, only hidden
            const confirm = screen.getByRole('button', { name: 'Confirm' })
            await waitFor(() => { expect(confirm.closest('.modal')).toHaveClass('show') })
            await userEvent.click(confirm)
            expect(await within(card).findByText('Email In Use')).toBeInTheDocument()
            const call = fetch.mock.calls.find(c => c[0] === 'https://accounts.test/account/email')
            expect(JSON.parse(call![1]!.body as string)).toEqual({ old_email: 'me@example.com', new_email: 'new@example.com' })
            // the name didn't change, so it wasn't sent
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/update')).toBe(false)
            expect(screen.getByLabelText('Email')).toHaveValue('new@example.com')
        })

        it('changes the password in a modal', async () => {
            const fetch = routeFetch({
                'https://accounts.test/account/password': () => new Response(JSON.stringify({ message: 'Invalid Password' }), { status: 400 }),
                'https://accounts.test/account': { account: me('user', null) },
            })
            await renderAccount('/account/profile')

            const card = (await screen.findByRole('heading', { name: 'Profile' })).closest('.card') as HTMLElement
            expect(screen.queryByLabelText('Old Password')).not.toBeInTheDocument()
            await userEvent.click(within(card).getByRole('button', { name: 'Change Password' }))
            const dialog = screen.getByRole('dialog', { name: 'Change Password' })
            expect(labelProblems()).toEqual([])

            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
            expect(await within(dialog).findByText('You must verify your current password')).toBeInTheDocument()

            await userEvent.type(within(dialog).getByLabelText('Old Password'), 'oldpassword')
            await userEvent.type(within(dialog).getByLabelText('New Password'), 'password1')
            await userEvent.type(within(dialog).getByLabelText('Repeat New Password'), 'password1')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
            expect(await within(dialog).findByText('Invalid Password')).toBeInTheDocument()
            const call = fetch.mock.calls.find(c => c[0] === 'https://accounts.test/account/password')
            expect(JSON.parse(call![1]!.body as string)).toEqual({ old_password: 'oldpassword', new_password: 'password1', email: 'me@example.com' })

            // cancel closes it, and it starts empty again
            await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
            expect(screen.queryByRole('dialog', { name: 'Change Password' })).not.toBeInTheDocument()
            await userEvent.click(within(card).getByRole('button', { name: 'Change Password' }))
            expect(within(screen.getByRole('dialog', { name: 'Change Password' })).getByLabelText('Old Password')).toHaveValue('')
        })
        it('stays logged in after changing the password', async () => {
            const fetch = routeFetch({
                'https://accounts.test/account/password': {},
                'https://accounts.test/account': { account: me('user', null) },
            })
            await renderAccount('/account/profile')

            const card = (await screen.findByRole('heading', { name: 'Profile' })).closest('.card') as HTMLElement
            await userEvent.click(within(card).getByRole('button', { name: 'Change Password' }))
            const dialog = screen.getByRole('dialog', { name: 'Change Password' })
            await userEvent.type(within(dialog).getByLabelText('Old Password'), 'oldpassword')
            await userEvent.type(within(dialog).getByLabelText('New Password'), 'password1')
            await userEvent.type(within(dialog).getByLabelText('Repeat New Password'), 'password1')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

            await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Change Password' })).not.toBeInTheDocument())
            expect(within(card).getByRole('status')).toHaveTextContent('Password changed.')
            expect(localStorage.getItem('currentUser')).not.toBeNull()
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/logout'))).toBe(false)
        })
    })

    it('shows other errors', async () => {
        routeFetch({ 'https://accounts.test/account': () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 }) })
        await renderAccount()
        expect(await screen.findByText('Server Error')).toBeInTheDocument()
    })

    describe('account list', () => {
        function routes(extra: Record<string, unknown> = {}) {
            return routeFetch({
                'https://accounts.test/account/all': { accounts: others() },
                'https://accounts.test/account': { account: me('admin', null) },
                ...extra,
            })
        }

        function row(name: string) {
            const table = screen.getByRole('table', { name: 'Accounts' })
            return within(table).getAllByRole('row').find(r => r.textContent.includes(name))!
        }

        function cells(name: string) {
            return within(row(name)).getAllByRole('cell').map(c => c.textContent)
        }

        function bodyOf(fetch: ReturnType<typeof routeFetch>, url: string) {
            const call = fetch.mock.calls.find(c => c[0] === url)
            return call ? JSON.parse(call[1]!.body as string) as unknown : undefined
        }

        it('sorts linked accounts after yours, with numbers in names in order', async () => {
            const registration = (id: number, name: string) => ({ id: id, name: name, email: `reg${id}@example.com`, type: 'user', locked: false, access: { results: 'registration' } })
            routeFetch({
                'https://accounts.test/account/all': { accounts: [
                    registration(10, 'Chronokeep Registration 11'),
                    { id: 2, name: 'Bob', email: 'bob@example.com', type: 'user', locked: false, access: {} },
                    registration(11, 'Chronokeep Registration 2'),
                    registration(12, 'chronokeep registration 1'),
                    { id: 3, name: 'Abe', email: 'abe@example.com', type: 'user', locked: false, access: {} },
                    me('admin', null),
                    registration(13, 'Zz Registration 3'),
                ] },
                'https://accounts.test/account': { account: me('admin', null) },
                'https://api.test/account/links': { links: [10, 11, 12].map(id => ({ main: 'me@example.com', sub: `reg${id}@example.com` })) },
            })
            await renderAccount('/account/accounts')

            await screen.findByText('Bob')
            const table = screen.getByRole('table', { name: 'Accounts' })
            await waitFor(() => expect(within(table).getAllByRole('button', { name: /^unlink / })).toHaveLength(3))
            const emails = within(table).getAllByRole('row').slice(1).map(r => within(r).getByText(/@example.com/).textContent)
            expect(emails).toEqual(['me@example.com', 'reg12@example.com', 'reg11@example.com', 'reg10@example.com', 'abe@example.com', 'bob@example.com', 'reg13@example.com'])
        })

        it('lists every account by name with what each can use', async () => {
            routes({ 'https://api.test/account/links': { links: [{ main: 'me@example.com', sub: 'amy@example.com' }, { main: 'zed@example.com', sub: 'gone@example.com' }] } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const table = screen.getByRole('table', { name: 'Accounts' })
            expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Account', 'Results', 'Remote', ''])
            const emails = within(table).getAllByRole('row').slice(1).map(r => within(r).getByText(/@example.com/).textContent)
            // you first, then those linked to you, then the rest
            expect(emails).toEqual(['me@example.com', 'amy@example.com', 'zed@example.com'])

            expect(cells('Zed').slice(0, 3)).toEqual(['Zedzed@example.com', 'No access', 'Paid'])
            expect(cells('Amy').slice(0, 3)).toEqual(['Amyamy@example.com', 'Registration', 'No access'])
            // marks beside the name say an account is locked, an admin, or linked to you
            expect(within(row('Zed')).getByRole('img', { name: 'Locked' })).toBeInTheDocument()
            expect(within(row('Amy')).getByRole('button', { name: 'unlink amy@example.com' })).toHaveAttribute('title', 'Linked to you. Click to unlink.')
            expect(screen.queryByText(/links aren't shown/)).not.toBeInTheDocument()
            // admins can use everything, so there's nothing to change, and you can't delete yourself
            expect(within(row('Me')).getByRole('img', { name: 'Admin' })).toBeInTheDocument()
            expect(cells('Me').slice(1, 3)).toEqual(['Admin', 'Admin'])
            expect(within(row('Me')).queryByRole('button', { name: 'edit access for me@example.com' })).not.toBeInTheDocument()
            expect(within(row('Me')).queryByRole('button', { name: 'delete me@example.com' })).not.toBeInTheDocument()
            // locked accounts can be unlocked, others locked, but never the first account
            expect(within(row('Zed')).getByRole('button', { name: 'unlock zed@example.com' })).toBeInTheDocument()
            expect(within(row('Amy')).getByRole('button', { name: 'lock amy@example.com' })).toBeInTheDocument()
            expect(within(row('Me')).queryByRole('button', { name: /lock/ })).not.toBeInTheDocument()
        })

        it('names the others an account linked to you is also linked to', async () => {
            routes({ 'https://api.test/account/links': { links: [{ main: 'me@example.com', sub: 'amy@example.com' }, { main: 'zed@example.com', sub: 'amy@example.com' }] } })
            await renderAccount('/account/accounts')

            const unlinkAmy = within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'unlink amy@example.com' })
            expect(unlinkAmy).toHaveAttribute('title', 'Linked to you and Zed. Click to unlink from you.')
        })

        it('links a registration account to you from its broken link, or one linked to someone else', async () => {
            const fetch = routes({
                'https://api.test/account/links': { links: [{ main: 'zed@example.com', sub: 'amy@example.com' }] },
                'https://api.test/account/link': { account: { email: 'amy@example.com' } },
            })
            await renderAccount('/account/accounts')

            const linkAmy = within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'link amy@example.com to you' })
            expect(linkAmy).toHaveAttribute('title', 'Linked to Zed. Click to link to you.')
            // only registration accounts on results can be linked
            expect(within(row('Zed')).queryByRole('button', { name: /link/ })).toBeNull()
            await userEvent.click(linkAmy)

            await waitFor(() => expect(bodyOf(fetch, 'https://api.test/account/link')).toEqual({ email: 'amy@example.com' }))
        })

        it('marks a registration account linked to no one with a broken link, and says when links could not be loaded', async () => {
            routes({ 'https://api.test/account/links': { links: [] } })
            await renderAccount('/account/accounts')

            const linkAmy = within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'link amy@example.com to you' })
            expect(linkAmy).toHaveAttribute('title', 'Not linked. Click to link to you.')
            expect(screen.queryByText(/links aren't shown/)).not.toBeInTheDocument()
        })

        it('says when results cannot say which accounts are linked', async () => {
            routes()
            await renderAccount('/account/accounts')

            expect(await screen.findByText("Results couldn't say which accounts are linked, so links aren't shown.")).toBeInTheDocument()
            expect(screen.getByRole('table', { name: 'Accounts' })).toBeInTheDocument()
        })

        it('changes access and loads the list again', async () => {
            const fetch = routes({ 'https://accounts.test/account/access': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'edit access for amy@example.com' }))
            await userEvent.selectOptions(within(row('Amy')).getByLabelText('Remote'), 'paid')
            // nothing is sent until it's saved
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/access')).toBe(false)
            await userEvent.click(within(row('Amy')).getByRole('button', { name: 'save access for amy@example.com' }))

            await waitFor(() => expect(fetch.mock.calls.filter(c => c[0] === 'https://accounts.test/account/all')).toHaveLength(2))
            // only the API that changed is sent
            const sent = fetch.mock.calls.filter(c => c[0] === 'https://accounts.test/account/access')
            expect(sent).toHaveLength(1)
            expect(bodyOf(fetch, 'https://accounts.test/account/access')).toEqual({ email: 'amy@example.com', service: 'remote', type: 'paid' })
            expect(within(row('Amy')).queryByRole('combobox')).not.toBeInTheDocument()
        })

        it('puts the access back when editing stops without saving', async () => {
            const fetch = routes()
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'edit access for amy@example.com' }))
            // while editing, edit is save and delete is cancel
            expect(within(row('Amy')).queryByRole('button', { name: 'delete amy@example.com' })).not.toBeInTheDocument()
            await userEvent.selectOptions(within(row('Amy')).getByLabelText('Remote'), 'paid')
            await userEvent.click(within(row('Amy')).getByRole('button', { name: 'cancel editing amy@example.com' }))

            expect(cells('Amy').slice(1, 3)).toEqual(['Registration', 'No access'])
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/access')).toBe(false)
        })

        it('unlocks a locked account', async () => {
            const fetch = routes({ 'https://accounts.test/account/unlock': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Zed'))).getByRole('button', { name: 'unlock zed@example.com' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/unlock')).toEqual({ email: 'zed@example.com' }))
        })

        it('locks an account', async () => {
            const fetch = routes({ 'https://accounts.test/account/lock': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'lock amy@example.com' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/lock')).toEqual({ email: 'amy@example.com' }))
        })

        it('deletes an account after confirming', async () => {
            const fetch = routes({ 'https://accounts.test/account/delete': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'delete amy@example.com' }))
            const modal = screen.getByText(/Delete Amy \(amy@example.com\)/).closest('.modal') as HTMLElement
            expect(modal).toHaveClass('show')
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/delete'))).toBe(false)
            await userEvent.click(within(modal).getByRole('button', { name: 'Delete' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/delete')).toEqual({ email: 'amy@example.com' }))
            const call = fetch.mock.calls.find(c => c[0] === 'https://accounts.test/account/delete')!
            expect(call[1]!.method).toBe('DELETE')
        })

        it('shows why a change failed', async () => {
            routes({ 'https://accounts.test/account/unlock': () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 }) })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Zed'))).getByRole('button', { name: 'unlock zed@example.com' }))

            expect(await screen.findByText('Server Error')).toBeInTheDocument()
        })

        async function openAdd() {
            await userEvent.click(screen.getByRole('button', { name: 'add account' }))
            return screen.getByRole('dialog', { name: 'Add Account' })
        }

        async function fillIn(dialog: HTMLElement, name: string, email: string, password = 'password1', repeat = password) {
            await userEvent.type(within(dialog).getByLabelText('Name'), name)
            await userEvent.type(within(dialog).getByLabelText('Email'), email)
            await userEvent.type(within(dialog).getByLabelText('Password'), password)
            await userEvent.type(within(dialog).getByLabelText('Confirm Password'), repeat)
        }

        it('adds an account with the access picked for it from a modal, with no way to make an admin account', async () => {
            const fetch = routes({ 'https://accounts.test/account/add': { account: { email: 'new@example.com' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            expect(screen.queryByRole('dialog', { name: 'Add Account' })).not.toBeInTheDocument()
            expect(within(screen.getByRole('table', { name: 'Accounts' })).queryByLabelText('Name')).not.toBeInTheDocument()
            const dialog = await openAdd()
            expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
            expect(within(dialog).queryByRole('switch')).not.toBeInTheDocument()
            await fillIn(dialog, 'New', 'new@example.com')
            await userEvent.selectOptions(within(dialog).getByLabelText('Results'), '')
            await userEvent.selectOptions(within(dialog).getByLabelText('Remote'), 'paid')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/add')).toEqual({
                account: { name: 'New', email: 'new@example.com', type: 'user', access: { remote: 'paid' } },
                password: 'password1',
            }))
            await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add Account' })).not.toBeInTheDocument())
        })

        it('adds a linked account when registration is picked on results, which can only register people', async () => {
            const fetch = routes({ 'https://api.test/account/link/add': { account: { name: 'Helper', email: 'helper@example.com', type: 'registration' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const dialog = await openAdd()
            await userEvent.selectOptions(within(dialog).getByLabelText('Remote'), 'paid')
            await userEvent.selectOptions(within(dialog).getByLabelText('Results'), 'registration')
            expect(within(dialog).getByLabelText('Remote')).toBeDisabled()
            expect(within(dialog).getByLabelText('Remote')).toHaveValue('')
            expect(within(dialog).getByText(/linked to yours/)).toBeInTheDocument()
            await fillIn(dialog, 'Helper', 'helper@example.com')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://api.test/account/link/add')).toEqual({ name: 'Helper', email: 'helper@example.com', password: 'password1' }))
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/add')).toBe(false)
        })

        it('checks the new account before sending it', async () => {
            const fetch = routes()
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const dialog = await openAdd()
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
            expect(await within(dialog).findByText('Name is required')).toBeInTheDocument()

            await fillIn(dialog, 'New', 'new@example.com', 'password1', 'password2')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
            expect(await within(dialog).findByText('Passwords must match')).toBeInTheDocument()
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/add')).toBe(false)
        })

        it('starts empty again after it is cancelled', async () => {
            routes()
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            let dialog = await openAdd()
            await userEvent.type(within(dialog).getByLabelText('Name'), 'Half Done')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
            expect(screen.queryByRole('dialog', { name: 'Add Account' })).not.toBeInTheDocument()

            dialog = await openAdd()
            expect(within(dialog).getByLabelText('Name')).toHaveValue('')
        })

        it('gives another account a new password without logging out', async () => {
            const fetch = routes({ 'https://accounts.test/account/password': {} })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            // you change your own on your profile, and the first account changes its own
            expect(screen.queryByRole('button', { name: 'change password for me@example.com' })).not.toBeInTheDocument()
            const actions = screen.getByRole('button', { name: 'change password for amy@example.com' }).closest('.ck-actions') as HTMLElement
            expect(within(actions).getAllByRole('button').map(b => within(b).getByRole('img').getAttribute('aria-label'))).toEqual(
                ['change password for amy@example.com', 'lock amy@example.com', 'edit access for amy@example.com', 'delete amy@example.com'])
            // the key stays put while its access is edited, but waits until that's done
            await userEvent.click(screen.getByRole('button', { name: 'edit access for amy@example.com' }))
            expect(screen.getByRole('button', { name: 'change password for amy@example.com' })).toBeDisabled()
            await userEvent.click(screen.getByRole('button', { name: 'cancel editing amy@example.com' }))
            await userEvent.click(screen.getByRole('button', { name: 'change password for amy@example.com' }))
            const dialog = screen.getByRole('dialog', { name: 'Amy' })
            expect(within(dialog).getByText('amy@example.com will be logged out everywhere.')).toBeInTheDocument()
            await userEvent.type(within(dialog).getByLabelText('New Password'), 'password1')
            await userEvent.type(within(dialog).getByLabelText('Confirm New Password'), 'password1')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/password')).toEqual({ new_password: 'password1', email: 'amy@example.com' }))
            await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Amy' })).not.toBeInTheDocument())
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/logout'))).toBe(false)
            expect(localStorage.getItem('currentUser')).not.toBeNull()
        })

        it('says why a password could not be changed', async () => {
            routes({ 'https://accounts.test/account/password': () => new Response(JSON.stringify({ message: 'Unknown Email' }), { status: 404 }) })
            await renderAccount('/account/accounts')

            await userEvent.click(await screen.findByRole('button', { name: 'change password for zed@example.com' }))
            const dialog = screen.getByRole('dialog', { name: 'Zed' })
            await userEvent.type(within(dialog).getByLabelText('New Password'), 'password1')
            await userEvent.type(within(dialog).getByLabelText('Confirm New Password'), 'password1')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

            expect(await within(dialog).findByText('Unknown Email')).toBeInTheDocument()
        })
    })

    describe('linked accounts', () => {
        function bodyOf(fetch: ReturnType<typeof routeFetch>, url: string) {
            const call = fetch.mock.calls.find(c => c[0] === url)
            return call ? JSON.parse(call[1]!.body as string) as unknown : undefined
        }

        // results answers with Pal linked until it's told to unlink them
        function paidRoutes(extra: Record<string, unknown> = {}) {
            let linked = [{ name: 'Pal', email: 'pal@example.com', type: 'registration' }]
            return routeFetch({
                'https://accounts.test/account': { account: me('user', { results: 'paid' }) },
                'https://api.test/account/unlink': () => {
                    linked = []
                    return new Response('{}', { status: 200 })
                },
                ...extra,
                'https://api.test/account': () => new Response(JSON.stringify(serviceResponse('paid', { linked })), { status: 200 }),
            })
        }

        async function openAdd() {
            await userEvent.click(screen.getByRole('button', { name: 'add account' }))
            return screen.getByRole('dialog', { name: 'Add Account' })
        }

        async function fillIn(dialog: HTMLElement, name: string, email: string) {
            await userEvent.type(within(dialog).getByLabelText('Name'), name)
            await userEvent.type(within(dialog).getByLabelText('Email'), email)
            await userEvent.type(within(dialog).getByLabelText('Password'), 'password1')
            await userEvent.type(within(dialog).getByLabelText('Confirm Password'), 'password1')
        }

        it('only makes linked registration accounts for accounts that are not admins', async () => {
            const fetch = paidRoutes({ 'https://api.test/account/link/add': { account: { name: 'Helper', email: 'helper@example.com', type: 'registration' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Pal')
            // only admins can change passwords
            expect(screen.queryByRole('button', { name: 'change password for pal@example.com' })).not.toBeInTheDocument()
            const dialog = await openAdd()
            expect(within(dialog).queryByLabelText('Results')).not.toBeInTheDocument()
            expect(within(dialog).queryByLabelText('Remote')).not.toBeInTheDocument()
            expect(within(dialog).getByText(/linked to yours/)).toBeInTheDocument()
            await fillIn(dialog, 'Helper', 'helper@example.com')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://api.test/account/link/add')).toEqual({ name: 'Helper', email: 'helper@example.com', password: 'password1' }))
            await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add Account' })).not.toBeInTheDocument())
        })

        it('shows why a linked account could not be made', async () => {
            paidRoutes({ 'https://api.test/account/link/add': () => new Response(JSON.stringify({ message: 'Account Already Exists' }), { status: 409 }) })
            await renderAccount('/account/accounts')

            await screen.findByText('Pal')
            const dialog = await openAdd()
            await fillIn(dialog, 'Pal', 'pal@example.com')
            await userEvent.click(within(dialog).getByRole('button', { name: 'Add' }))

            expect(await within(dialog).findByText('Account Already Exists')).toBeInTheDocument()
        })

        it('unlinks an account after confirming', async () => {
            const fetch = paidRoutes()
            await renderAccount('/account/accounts')

            await userEvent.click(await screen.findByRole('button', { name: 'unlink pal@example.com' }))
            const modal = screen.getByText(/Unlink Pal \(pal@example.com\)/).closest('.modal') as HTMLElement
            expect(modal).toHaveClass('show')
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/unlink'))).toBe(false)
            await userEvent.click(within(modal).getByRole('button', { name: 'Unlink' }))

            await waitFor(() => expect(screen.queryByText('pal@example.com')).not.toBeInTheDocument())
            expect(bodyOf(fetch, 'https://api.test/account/unlink')).toEqual({ email: 'pal@example.com' })
        })
    })
})

describe('Checkin page', () => {
    async function renderCheckin(response: unknown) {
        routeFetch({ '/r/participants': response })
        const { default: Checkin } = await import('./Checkin')
        renderAt('/checkin/test-race/2020', '/checkin/:slug/:year?', <Checkin />)
    }

    // just the name, without the bib shown next to it
    function names() {
        return Array.from(document.querySelectorAll('.part-name-holder')).map(el => el.firstChild?.textContent)
    }

    it('lists participants sorted by name and filters by search', async () => {
        await renderCheckin({
            event: makeEvent(),
            year: makeYear(),
            participants: [
                makeParticipant({ id: '1', first: 'Zed', last: 'Smith' }),
                makeParticipant({ id: '2', first: 'Amy', last: 'Smith' }),
                makeParticipant({ id: '3', first: 'Bob', last: 'Jones', distance: '10K' }),
            ],
        })

        expect(await screen.findByText('2020 Test Race Check-in')).toBeInTheDocument()
        expect(names()).toEqual(['Bob Jones', 'Amy Smith', 'Zed Smith'])
        // the title is set in an effect once the page has drawn
        await waitFor(() => { expect(document.title).toBe('Chronokeep - 2020 Test Race Check-in') })

        await userEvent.type(screen.getByPlaceholderText('Search by name or bib'), 'SMITH ')
        expect(names()).toEqual(['Amy Smith', 'Zed Smith'])
    })

    it('finds participants by bib and shows their bib', async () => {
        await renderCheckin({
            event: makeEvent(),
            year: makeYear(),
            participants: [
                makeParticipant({ id: '1', bib: '12', first: 'Zed', last: 'Smith' }),
                makeParticipant({ id: '2', bib: '', first: 'Amy', last: 'Smith' }),
            ],
        })
        expect(await screen.findByText('Bib 12')).toBeInTheDocument()
        await userEvent.type(screen.getByPlaceholderText('Search by name or bib'), '12')
        expect(names()).toEqual(['Zed Smith'])
    })

    it('warns when a bib is already taken and does not save it', async () => {
        const fetch = routeFetch({
            '/r/participants': {
                event: makeEvent(),
                year: makeYear(),
                participants: [
                    makeParticipant({ id: '1', bib: '12', first: 'Zed', last: 'Smith' }),
                    makeParticipant({ id: '2', bib: '', first: 'Amy', last: 'Smith' }),
                ],
            },
        })
        const { default: Checkin } = await import('./Checkin')
        renderAt('/checkin/test-race/2020', '/checkin/:slug/:year?', <Checkin />)

        await userEvent.click(await screen.findByText('Amy Smith'))
        await userEvent.type(screen.getByLabelText('Bib'), ' 12')
        expect(screen.getByText('Bib 12 is already assigned to Zed Smith.')).toBeInTheDocument()
        expect(screen.getByLabelText('Bib')).toHaveClass('is-invalid')

        await userEvent.click(screen.getByRole('button', { name: 'save Amy Smith' }))
        const updates = fetch.mock.calls.filter(call => String(call[0]).endsWith('/r/participants/update'))
        expect(updates).toEqual([])
        expect(screen.getByText('Bib 12 is already assigned to Zed Smith.')).toBeInTheDocument()
    })

    it('connects every check-in label to its own row', async () => {
        await renderCheckin({
            event: makeEvent(),
            year: makeYear(),
            participants: [
                makeParticipant({ id: '1', first: 'Zed', last: 'Smith' }),
                makeParticipant({ id: '2', first: 'Amy', last: 'Smith' }),
            ],
        })

        // open both rows' forms
        await userEvent.click(await screen.findByText('Amy Smith'))
        await userEvent.click(screen.getByText('Zed Smith'))

        expect(labelProblems()).toEqual([])
        // each row's First Name label reaches that row's input
        expect(screen.getAllByLabelText('First Name').map(input => (input as HTMLInputElement).value)).toEqual(expect.arrayContaining(['Amy', 'Zed']))
    })

    it('edits a participant one field to a line, with a switch and a cancel button', async () => {
        await renderCheckin({
            event: makeEvent(),
            year: makeYear(),
            participants: [makeParticipant({ id: '1', first: 'Amy', last: 'Smith', anonymous: true, gender: 'Woman' }), makeParticipant({ id: '2', first: 'Bob', last: 'Jones', gender: 'Man' })],
        })

        // clicking beside a name doesn't open it, only the name's card does
        const label = (await screen.findByRole('button', { name: /Amy Smith/ })).parentElement!
        await userEvent.click(label)
        expect(document.getElementById('part-form-1')).toBeNull()
        const scrollIntoView = vi.fn()
        HTMLElement.prototype.scrollIntoView = scrollIntoView
        await userEvent.click(screen.getByRole('button', { name: /Amy Smith/ }))
        const form = document.getElementById('part-form-1')!
        // it scrolls so the opened card shows
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
        expect(scrollIntoView.mock.contexts[0]).toHaveClass('ck-checkin-card')
        expect(within(form).getByRole('switch', { name: 'Anonymous' })).toBeChecked()
        expect(within(form).getAllByRole('switch')).toHaveLength(1)
        // gender suggests what the others are given but takes anything
        const gender = within(form).getByRole('combobox', { name: 'Gender' })
        expect(Array.from(document.getElementById(gender.getAttribute('list')!)!.querySelectorAll('option')).map(o => o.value)).toEqual(['Man', 'Woman', 'Non-Binary'])
        await userEvent.clear(gender)
        await userEvent.type(gender, 'Agender')
        expect(gender).toHaveValue('Agender')
        expect(within(form).queryByRole('checkbox')).not.toBeInTheDocument()
        // the shirt is only chosen when someone's added
        expect(within(form).getByLabelText('T-shirt')).toBeDisabled()

        await userEvent.click(within(form).getByRole('button', { name: 'cancel editing Amy Smith' }))
        expect(document.getElementById('part-form-1')).toBeNull()
        expect(screen.getByText('Amy Smith')).toBeInTheDocument()
    })

    it('adds a participant from the Add Participant button', async () => {
        await renderCheckin({ event: makeEvent(), year: makeYear(), participants: [makeParticipant({ id: '1', first: 'Amy', last: 'Smith' })] })

        await userEvent.click(await screen.findByRole('button', { name: 'Add Participant' }))
        const form = document.getElementById('add-part-form')!
        expect(within(form).getByText('New Participant')).toBeInTheDocument()
        expect(within(form).getByLabelText('T-shirt')).toBeEnabled()
        expect(within(form).getByRole('switch', { name: 'Anonymous' })).not.toBeChecked()
        await userEvent.click(within(form).getByRole('button', { name: 'cancel adding participant' }))
        expect(document.getElementById('add-part-form')).toBeNull()
    })

    it('shows 50 participants, more at the bottom, and a search starts back at the top', async () => {
        const people = Array.from({ length: 120 }, (_, i) => makeParticipant({ id: `${i}`, first: `Person${String(i).padStart(3, '0')}`, last: 'Smith' }))
        await renderCheckin({ event: makeEvent(), year: makeYear(), participants: people })

        await screen.findByText('Person000 Smith')
        expect(names()).toHaveLength(50)
        expect(screen.queryByRole('navigation', { name: 'Participant pages' })).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Show More (70 left)' }))
        expect(names()).toHaveLength(100)
        await userEvent.click(screen.getByRole('button', { name: 'Show More (20 left)' }))
        expect(names()).toHaveLength(120)
        expect(screen.queryByRole('button', { name: /Show More/ })).not.toBeInTheDocument()

        await userEvent.type(screen.getByRole('searchbox', { name: 'Search by name or bib' }), 'person0')
        expect(names()).toHaveLength(50)
        expect(screen.getByRole('button', { name: 'Show More (50 left)' })).toBeInTheDocument()
        await userEvent.clear(screen.getByRole('searchbox', { name: 'Search by name or bib' }))
        expect(names()).toHaveLength(50)
    })

    it('shows more when the bottom of the list scrolls into view', async () => {
        let seen: IntersectionObserverCallback | null = null
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback: IntersectionObserverCallback) { seen = callback }
            observe() {}
            disconnect() {}
        })
        const people = Array.from({ length: 60 }, (_, i) => makeParticipant({ id: `${i}`, first: `Person${String(i).padStart(3, '0')}`, last: 'Smith' }))
        await renderCheckin({ event: makeEvent(), year: makeYear(), participants: people })

        await screen.findByText('Person000 Smith')
        expect(names()).toHaveLength(50)
        // the page starts watching the bottom of the list in an effect once it has drawn
        await waitFor(() => { expect(seen).not.toBeNull() })
        act(() => seen!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver))
        expect(names()).toHaveLength(60)
        vi.unstubAllGlobals()
    })

    it('checks people in when they are saved, and marks them', async () => {
        const fetch = routeFetch({
            '/r/participants/update': () => {
                const body = JSON.parse(fetch.mock.calls.find(c => String(c[0]).endsWith('/r/participants/update'))![1]!.body as string) as { participant: Participant }
                return new Response(JSON.stringify({ participant: { ...body.participant, updated_at: 5 } }), { status: 200 })
            },
            '/r/participants': {
                event: makeEvent(),
                year: makeYear(),
                participants: [
                    makeParticipant({ id: '1', bib: '12', first: 'Zed', last: 'Smith', checked_in: true }),
                    makeParticipant({ id: '2', bib: '14', first: 'Amy', last: 'Smith', sms_enabled: true }),
                ],
            },
        })
        const { default: Checkin } = await import('./Checkin')
        renderAt('/checkin/test-race/2020', '/checkin/:slug/:year?', <Checkin />)

        const zed = await screen.findByRole('button', { name: /Zed Smith/ })
        const amy = screen.getByRole('button', { name: /Amy Smith/ })
        expect(within(zed).getByRole('img', { name: 'checked in' })).toBeInTheDocument()
        expect(within(amy).queryByRole('img', { name: 'checked in' })).not.toBeInTheDocument()

        await userEvent.click(amy)
        await userEvent.click(screen.getByRole('button', { name: 'save Amy Smith' }))
        await waitFor(() => expect(document.getElementById('part-form-2')).toBeNull())
        const sent = JSON.parse(fetch.mock.calls.find(c => String(c[0]).endsWith('/r/participants/update'))![1]!.body as string) as { participant: Participant }
        expect(sent.participant.checked_in).toBe(true)
        expect(sent.participant.sms_enabled).toBe(false)
        expect(within(screen.getByRole('button', { name: /Amy Smith/ })).getByRole('img', { name: 'checked in' })).toBeInTheDocument()
    })

    it('says when there is nobody to check in', async () => {
        await renderCheckin({ event: makeEvent(), year: makeYear(), participants: [] })
        expect(await screen.findByText('No participants to check-in.')).toBeInTheDocument()
    })

    it('sends logged out users to the login page', async () => {
        localStorage.setItem('currentUser', JSON.stringify({ access_token: 'a', refresh_token: '' }))
        await renderCheckin(() => new Response(JSON.stringify({ message: 'expired' }), { status: 401 }))
        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
    })

    it('shows other errors', async () => {
        await renderCheckin(() => new Response(JSON.stringify({ message: 'Event Not Found' }), { status: 404 }))
        expect(await screen.findByText('You appear to be off course.')).toBeInTheDocument()
    })
})
