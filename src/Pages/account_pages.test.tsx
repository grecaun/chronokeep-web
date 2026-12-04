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
        expect(menu()).toEqual(['Profile', 'Results'])
        expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByAltText('delete key key-1')).toBeInTheDocument()
        expect(screen.queryByText('Linked Accounts')).not.toBeInTheDocument()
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
        })
        await renderAccount()

        expect(await screen.findByText('Linked Accounts')).toBeInTheDocument()
        expect(menu()).toEqual(['Profile', 'Results', 'Remote', 'Accounts'])
    })

    it('switches sections from the menu', async () => {
        routeFetch({
            'https://accounts.test/account': { account: me('user', { results: 'free', remote: 'free' }) },
            'https://api.test/account': serviceResponse('free', { events: [makeEvent({ name: 'My Race', slug: 'my-race' })] }),
            'https://remote.test/account': serviceResponse('free', { keys: null }),
        })
        await renderAccount()

        expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument()
        await userEvent.click(screen.getByRole('link', { name: 'Remote' }))
        expect(screen.getByTestId('location')).toHaveTextContent('/account/remote')
        await waitFor(() => expect(screen.queryByRole('heading', { name: 'Events' })).not.toBeInTheDocument())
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
            'https://api.test/account': serviceResponse('admin', { linked: [{ name: 'Pal', email: 'pal@example.com', type: 'free' }] }),
        })
        await renderAccount(`/account/${section}`)

        await screen.findAllByText(section === 'profile' ? 'Old Password' : section === 'results' ? 'Keys' : 'Add Account')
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

    it('deletes a key after confirming', async () => {
        const fetch = routeFetch({
            'https://accounts.test/account': { account: me('user') },
            'https://api.test/account': serviceResponse('free'),
            '/key/delete': {},
        })
        await renderAccount()

        await userEvent.click(await screen.findByAltText('edit key key-1'))
        await userEvent.click(screen.getByAltText('delete key key-1'))
        expect(screen.getByText('Deletion of this key is permanent.').closest('.modal')).toHaveClass('show')
        await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

        await waitFor(() => expect(screen.queryByAltText('delete key key-1')).not.toBeInTheDocument())
        expect(screen.getByAltText('delete key key-2')).toBeInTheDocument()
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

        await userEvent.click(await screen.findByAltText('edit key key-1'))
        await userEvent.click(screen.getByAltText('delete key key-1'))
        const modal = screen.getByText('Deletion of this key is permanent.').closest('.modal') as HTMLElement
        await userEvent.click(within(modal).getByRole('button', { name: 'Cancel' }))

        expect(modal).not.toHaveClass('show')
        expect(screen.getByAltText('delete key key-1')).toBeInTheDocument()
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
            return screen.getAllByRole('listitem').find(li => li.textContent.includes(name))!
        }

        function bodyOf(fetch: ReturnType<typeof routeFetch>, url: string) {
            const call = fetch.mock.calls.find(c => c[0] === url)
            return call ? JSON.parse(call[1]!.body as string) as unknown : undefined
        }

        it('lists every account by name with what each can use', async () => {
            routes()
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            const names = screen.getAllByRole('listitem').map(li => within(li).getByText(/@example.com/).textContent)
            expect(names).toEqual(['amy@example.com', 'me@example.com', 'zed@example.com'])

            expect(within(row('Zed')).getByText('Locked')).toBeInTheDocument()
            expect(within(row('Zed')).getByLabelText('Results')).toHaveValue('')
            expect(within(row('Zed')).getByLabelText('Remote')).toHaveValue('paid')
            expect(within(row('Amy')).getByLabelText('Results')).toHaveValue('registration')
            // admins can use everything, and you can't delete yourself
            expect(within(row('Me')).getByText('Admin', { selector: 'span' })).toBeInTheDocument()
            expect(within(row('Me')).getByLabelText('Remote')).toBeDisabled()
            expect(within(row('Me')).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
            expect(within(row('Amy')).queryByRole('button', { name: 'Unlock' })).not.toBeInTheDocument()
        })

        it('changes access and loads the list again', async () => {
            const fetch = routes({ 'https://accounts.test/account/access': {} })
            await renderAccount('/account/accounts')

            await userEvent.selectOptions(within(await waitFor(() => row('Amy'))).getByLabelText('Remote'), 'free')

            await waitFor(() => expect(fetch.mock.calls.filter(c => c[0] === 'https://accounts.test/account/all')).toHaveLength(2))
            expect(bodyOf(fetch, 'https://accounts.test/account/access')).toEqual({ email: 'amy@example.com', service: 'remote', type: 'free' })
        })

        it('unlocks a locked account', async () => {
            const fetch = routes({ 'https://accounts.test/account/unlock': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Zed'))).getByRole('button', { name: 'Unlock' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/unlock')).toEqual({ email: 'zed@example.com' }))
        })

        it('deletes an account after confirming', async () => {
            const fetch = routes({ 'https://accounts.test/account/delete': {} })
            await renderAccount('/account/accounts')

            await userEvent.click(within(await waitFor(() => row('Amy'))).getByRole('button', { name: 'Delete' }))
            const modal = screen.getByText(/Delete Amy \(amy@example.com\)/).closest('.modal') as HTMLElement
            expect(modal).toHaveClass('show')
            expect(fetch.mock.calls.some(c => c[0].endsWith('/account/delete'))).toBe(false)
            await userEvent.click(within(modal).getByRole('button', { name: 'Delete' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/delete')).toEqual({ email: 'amy@example.com' }))
            const call = fetch.mock.calls.find(c => c[0] === 'https://accounts.test/account/delete')!
            expect(call[1]!.method).toBe('DELETE')
        })

        it('shows why a change failed', async () => {
            routes({ 'https://accounts.test/account/access': () => new Response(JSON.stringify({ message: 'Unknown Service' }), { status: 400 }) })
            await renderAccount('/account/accounts')

            await userEvent.selectOptions(within(await waitFor(() => row('Amy'))).getByLabelText('Remote'), 'paid')

            expect(await screen.findByText('Unknown Service')).toBeInTheDocument()
        })

        it('adds an account with the access picked for it', async () => {
            const fetch = routes({ 'https://accounts.test/account/add': { account: { email: 'new@example.com' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            await userEvent.type(screen.getByLabelText('Name'), 'New')
            await userEvent.type(screen.getByLabelText('Email'), 'new@example.com')
            await userEvent.type(screen.getByLabelText('Password'), 'password1')
            await userEvent.selectOptions(screen.getByLabelText('Results', { selector: '#add-account-results' }), '')
            await userEvent.selectOptions(screen.getByLabelText('Remote', { selector: '#add-account-remote' }), 'paid')
            await userEvent.click(screen.getByRole('button', { name: 'Add' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/add')).toEqual({
                account: { name: 'New', email: 'new@example.com', type: 'user', access: { remote: 'paid' } },
                password: 'password1',
            }))
        })

        it('adds an admin, who needs no access picked', async () => {
            const fetch = routes({ 'https://accounts.test/account/add': { account: { email: 'boss@example.com' } } })
            await renderAccount('/account/accounts')

            await screen.findByText('Amy')
            await userEvent.type(screen.getByLabelText('Name'), 'Boss')
            await userEvent.type(screen.getByLabelText('Email'), 'boss@example.com')
            await userEvent.type(screen.getByLabelText('Password'), 'password1')
            await userEvent.click(screen.getByLabelText('Admin on every API'))
            expect(document.getElementById('add-account-remote')).toBeNull()
            await userEvent.click(screen.getByRole('button', { name: 'Add' }))

            await waitFor(() => expect(bodyOf(fetch, 'https://accounts.test/account/add')).toEqual({
                account: { name: 'Boss', email: 'boss@example.com', type: 'admin', access: {} },
                password: 'password1',
            }))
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
