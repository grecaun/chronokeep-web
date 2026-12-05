import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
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
        // registration sits above results, so results and remote are next to each other
        expect(menu()).toEqual(['Profile', 'Registration', 'Results'])
        expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByRole('img', { name: 'delete key key-1' })).toBeInTheDocument()
        expect(document.title).toBe('Chronokeep - Account')
    })

    it('opens the profile for an account without any API', async () => {
        const fetch = routeFetch({ 'https://accounts.test/account': { account: me('user', null) } })
        await renderAccount()

        expect(await screen.findByText('Old Password')).toBeInTheDocument()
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
        expect(menu()).toEqual(['Profile', 'Registration', 'Results', 'Remote', 'Accounts'])
    })

    it('shows only the accounts linked to a paid account in its accounts section', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'paid' }) },
            'https://api.test/account': serviceResponse('paid', { linked: [{ name: 'Pal', email: 'pal@example.com', type: 'registration' }] }),
        })
        await renderAccount('/account/accounts')

        const table = await screen.findByRole('table', { name: 'Accounts' })
        expect(menu()).toEqual(['Profile', 'Registration', 'Results', 'Accounts'])
        const rows = within(table).getAllByRole('row')
        expect(rows).toHaveLength(3)
        expect(within(rows[1]).getAllByRole('cell').map(c => c.textContent).slice(0, 3)).toEqual(['Palpal@example.com', 'Registration', 'No access'])
        // it's marked as linked to you, and can only be unlinked
        expect(within(rows[1]).getAllByRole('button').map(b => within(b).getByRole('img').getAttribute('aria-label'))).toEqual(['unlink pal@example.com'])
        expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/all')).toBe(false)
    })

    it('shows the events in their own section', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free', { events: [makeEvent({ name: 'My Race', slug: 'my-race' })] }),
        })
        await renderAccount('/account/registration')

        expect(await screen.findByRole('heading', { name: 'Registration' })).toBeInTheDocument()
        expect(screen.getByText('My Race')).toBeInTheDocument()
        expect(screen.queryByText('Keys')).not.toBeInTheDocument()
    })

    it('lists 15 events at a time, newest first, and searches them by name', async () => {
        // event 1 is the oldest, event 20 the newest
        const events = Array.from({ length: 20 }, (_, i) => makeEvent({
            name: `Race ${i + 1}`,
            slug: `race-${i + 1}`,
            recent_time: `2024-01-${`${i + 1}`.padStart(2, '0')}T08:00:00Z`,
        }))
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free', { events }),
        })
        await renderAccount('/account/registration')

        const card = (await screen.findByRole('heading', { name: 'Registration' })).closest('.card') as HTMLElement
        const names = () => within(card).queryAllByRole('link').map(l => l.firstChild?.textContent)
        expect(names()).toHaveLength(15)
        expect(names()[0]).toBe('Race 20')
        expect(within(card).getByRole('link', { name: /Race 20/ })).toHaveAttribute('href', '/checkin/race-20')
        await userEvent.click(within(card).getByRole('button', { name: '2' }))
        expect(names()).toEqual(['Race 5', 'Race 4', 'Race 3', 'Race 2', 'Race 1'])

        // a search starts back on the first page
        await userEvent.type(within(card).getByRole('searchbox', { name: 'Search events' }), 'race 1')
        expect(names()).toEqual(['Race 19', 'Race 18', 'Race 17', 'Race 16', 'Race 15', 'Race 14', 'Race 13', 'Race 12', 'Race 11', 'Race 10', 'Race 1'])
        expect(within(card).queryByRole('navigation', { name: 'Event pages' })).toBeNull()
        await userEvent.type(within(card).getByRole('searchbox', { name: 'Search events' }), 'x')
        expect(within(card).getByText('No events match your search.')).toBeInTheDocument()
    })

    it('says when there are no events', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
        })
        await renderAccount('/account/registration')

        expect(await screen.findByText('No events yet.')).toBeInTheDocument()
    })

    it('switches sections from the menu', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'free', remote: 'free' }) },
            'https://api.test/account': serviceResponse('free', { events: [makeEvent({ name: 'My Race', slug: 'my-race' })] }),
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
        expect(await screen.findByText('Old Password')).toBeInTheDocument()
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

        await screen.findAllByText(section === 'profile' ? 'Old Password' : section === 'results' ? 'Keys' : 'Amy')
        expect(labelProblems()).toEqual([])
    })

    it('hides keys from registration accounts', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'registration' }) },
            'https://api.test/account': serviceResponse('registration'),
        })
        await renderAccount()

        await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
        expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')
        expect(screen.queryByText('Keys')).not.toBeInTheDocument()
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
            await waitFor(() => expect(menu()).toEqual(['Profile', 'Registration', 'Results']))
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
            expect(menu()).toEqual(['Profile', 'Registration', 'Results'])
            expect(localStorage.getItem('currentUser')).not.toBeNull()
        })

        it('does not try remote again until it is due', async () => {
            localStorage.setItem('features', JSON.stringify({ remote: { working: false, checked: Date.now() } }))
            const fetch = routeFetch(routes(rejected))
            await renderAccount()

            expect(await screen.findByText('Keys')).toBeInTheDocument()
            expect(menu()).toEqual(['Profile', 'Registration', 'Results'])
            expect(fetch.mock.calls.some(c => c[0].startsWith('https://remote.test'))).toBe(false)
        })

        it('shows remote again once a later check works', async () => {
            localStorage.setItem('features', JSON.stringify({ remote: { working: false, checked: Date.now() - 1000 * 60 * 61 } }))
            routeFetch(routes(serviceResponse('free')))
            await renderAccount()

            expect(await screen.findByText('Keys')).toBeInTheDocument()
            await waitFor(() => expect(menu()).toEqual(['Profile', 'Registration', 'Results', 'Remote']))
            expect(remembered().remote.working).toBe(true)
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

        it('lists every account by name with what each can use', async () => {
            routes({ 'https://api.test/account/links': { links: [{ main: 'me@example.com', sub: 'amy@example.com' }, { main: 'zed@example.com', sub: 'gone@example.com' }] } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const table = screen.getByRole('table', { name: 'Accounts' })
            expect(within(table).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Account', 'Results', 'Remote', ''])
            const emails = within(table).getAllByRole('row').slice(1, -1).map(r => within(r).getByText(/@example.com/).textContent)
            expect(emails).toEqual(['amy@example.com', 'me@example.com', 'zed@example.com'])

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

        function addRow() {
            const rows = within(screen.getByRole('table', { name: 'Accounts' })).getAllByRole('row')
            return rows[rows.length - 1]
        }

        it('adds an account with the access picked for it, as the last row, with no way to make an admin', async () => {
            const fetch = routes({ 'https://accounts.test/account/add': { account: { email: 'new@example.com' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const add = addRow()
            expect(within(add).queryByRole('checkbox')).not.toBeInTheDocument()
            expect(within(add).getByRole('switch', { name: 'Linked account' })).not.toBeChecked()
            await userEvent.type(within(add).getByLabelText('Name'), 'New')
            await userEvent.type(within(add).getByLabelText('Email'), 'new@example.com')
            await userEvent.type(within(add).getByLabelText('Password'), 'password1')
            await userEvent.selectOptions(within(add).getByLabelText('Results'), '')
            await userEvent.selectOptions(within(add).getByLabelText('Remote'), 'paid')
            await userEvent.click(within(add).getByRole('button', { name: 'add account' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/add')).toEqual({
                account: { name: 'New', email: 'new@example.com', type: 'user', access: { remote: 'paid' } },
                password: 'password1',
            }))
        })

        it('adds a linked account, which can only register people on results, when the switch is on', async () => {
            const fetch = routes({ 'https://api.test/account/link/add': { account: { name: 'Helper', email: 'helper@example.com', type: 'registration' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const add = addRow()
            await userEvent.click(within(add).getByRole('switch', { name: 'Linked account' }))
            expect(within(add).getByLabelText('Results')).toBeDisabled()
            expect(within(add).getByLabelText('Results')).toHaveValue('registration')
            expect(within(add).getByLabelText('Remote')).toBeDisabled()
            expect(within(add).getByLabelText('Remote')).toHaveValue('')
            await userEvent.type(within(add).getByLabelText('Name'), 'Helper')
            await userEvent.type(within(add).getByLabelText('Email'), 'helper@example.com')
            await userEvent.type(within(add).getByLabelText('Password'), 'password1')
            await userEvent.click(within(add).getByRole('button', { name: 'add account' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://api.test/account/link/add')).toEqual({ name: 'Helper', email: 'helper@example.com', password: 'password1' }))
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/add')).toBe(false)
        })

        it('checks the new account before sending it', async () => {
            const fetch = routes()
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            await userEvent.click(screen.getByRole('button', { name: 'add account' }))

            expect(await screen.findByText('Name is required')).toBeInTheDocument()
            expect(fetch.mock.calls.some(c => c[0] === 'https://accounts.test/account/add')).toBe(false)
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

        function addRow() {
            const rows = within(screen.getByRole('table', { name: 'Accounts' })).getAllByRole('row')
            return rows[rows.length - 1]
        }

        it('only makes linked registration accounts for accounts that are not admins', async () => {
            const fetch = paidRoutes({ 'https://api.test/account/link/add': { account: { name: 'Helper', email: 'helper@example.com', type: 'registration' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Pal')
            const add = addRow()
            const linked = within(add).getByRole('switch', { name: 'Linked account' })
            expect(linked).toBeChecked()
            expect(linked).toBeDisabled()
            expect(within(add).getByLabelText('Results')).toBeDisabled()
            expect(within(add).getByLabelText('Results')).toHaveValue('registration')
            expect(within(add).getByLabelText('Remote')).toBeDisabled()
            await userEvent.type(within(add).getByLabelText('Name'), 'Helper')
            await userEvent.type(within(add).getByLabelText('Email'), 'helper@example.com')
            await userEvent.type(within(add).getByLabelText('Password'), 'password1')
            await userEvent.click(within(add).getByRole('button', { name: 'add account' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://api.test/account/link/add')).toEqual({ name: 'Helper', email: 'helper@example.com', password: 'password1' }))
            await waitFor(() => expect(within(addRow()).getByLabelText('Name')).toHaveValue(''))
        })

        it('shows why a linked account could not be made', async () => {
            paidRoutes({ 'https://api.test/account/link/add': () => new Response(JSON.stringify({ message: 'Account Already Exists' }), { status: 409 }) })
            await renderAccount('/account/accounts')

            await screen.findByText('Pal')
            const add = addRow()
            await userEvent.type(within(add).getByLabelText('Name'), 'Pal')
            await userEvent.type(within(add).getByLabelText('Email'), 'pal@example.com')
            await userEvent.type(within(add).getByLabelText('Password'), 'password1')
            await userEvent.click(within(add).getByRole('button', { name: 'add account' }))

            expect(await within(add).findByText('Account Already Exists')).toBeInTheDocument()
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

        expect(await screen.findByText('2020 Test Race Results')).toBeInTheDocument()
        expect(names()).toEqual(['Bob Jones', 'Amy Smith', 'Zed Smith'])
        expect(document.title).toBe('Chronokeep - 2020 Test Race Check-in')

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

        await userEvent.click(screen.getByAltText('save name'))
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
