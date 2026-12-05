import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchBody, jsonResponse, mockFetch } from '../../test/helpers'
import { Key, Participant } from '../../Interfaces/types'

const tokens = { access_token: 'access', refresh_token: 'refresh' }

type UserService = Awaited<ReturnType<typeof loadServices>>['userService']

async function loadServices() {
    vi.resetModules()
    const { userService } = await import('./user.service')
    const { authenticationService } = await import('./authentication.service')
    return { userService, authenticationService }
}

function requestOf(fetch: ReturnType<typeof vi.fn>, call = 0) {
    const [url, opts] = fetch.mock.calls[call] as [string, RequestInit]
    return { url, method: opts.method, headers: opts.headers as Record<string, string> }
}

beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('currentUser', JSON.stringify(tokens))
})

describe('userService requests', () => {
    const key: Key = { name: 'Key', value: 'k1', type: 'read', allowed_hosts: '', valid_until: '' }
    const participant = { id: '1', first: 'Jane', last: 'Doe' } as unknown as Participant

    it.each([
        ['getAPIKeys', (s: UserService) => s.getAPIKeys('me@example.com', 'results'), 'https://api.test/key', 'POST', { email: 'me@example.com' }],
        ['remote getAPIKeys', (s: UserService) => s.getAPIKeys('me@example.com', 'remote'), 'https://remote.test/key', 'POST', { email: 'me@example.com' }],
        ['deleteAPIKey', (s: UserService) => s.deleteAPIKey('k1', 'results'), 'https://api.test/key/delete', 'DELETE', { key: 'k1' }],
        ['updateAPIKey', (s: UserService) => s.updateAPIKey(key, 'remote'), 'https://remote.test/key/update', 'PUT', { key }],
        ['addAPIKey', (s: UserService) => s.addAPIKey(key, 'results'), 'https://api.test/key/add', 'POST', { key }],
        ['getAccountInfo', (s: UserService) => s.getAccountInfo('results'), 'https://api.test/account', 'POST', {}],
        ['remote getAccountInfo', (s: UserService) => s.getAccountInfo('remote'), 'https://remote.test/account', 'POST', {}],
        ['getMyAccount', (s: UserService) => s.getMyAccount(), 'https://accounts.test/account', 'POST', {}],
        ['updateAccountInfo', (s: UserService) => s.updateAccountInfo('Me', 'me@example.com', 'admin'), 'https://accounts.test/account/update', 'PUT', { account: { name: 'Me', email: 'me@example.com', type: 'admin' } }],
        ['addAccount', (s: UserService) => s.addAccount('Me', 'me@example.com', 'user', 'pw', { remote: 'free' }), 'https://accounts.test/account/add', 'POST', { account: { name: 'Me', email: 'me@example.com', type: 'user', access: { remote: 'free' } }, password: 'pw' }],
        ['setAccess', (s: UserService) => s.setAccess('o@example.com', 'remote', 'paid'), 'https://accounts.test/account/access', 'PUT', { email: 'o@example.com', service: 'remote', type: 'paid' }],
        ['lockAccount', (s: UserService) => s.lockAccount('o@example.com'), 'https://accounts.test/account/lock', 'POST', { email: 'o@example.com' }],
        ['unlockAccount', (s: UserService) => s.unlockAccount('o@example.com'), 'https://accounts.test/account/unlock', 'POST', { email: 'o@example.com' }],
        ['deleteAccount', (s: UserService) => s.deleteAccount('o@example.com'), 'https://accounts.test/account/delete', 'DELETE', { email: 'o@example.com' }],
        ['addLinkedAccount', (s: UserService) => s.addLinkedAccount('Pal', 'o@example.com', 'password1'), 'https://api.test/account/link/add', 'POST', { name: 'Pal', email: 'o@example.com', password: 'password1' }],
        ['linkAccount', (s: UserService) => s.linkAccount('o@example.com'), 'https://api.test/account/link', 'PUT', { email: 'o@example.com' }],
        ['removeLinkedAccount', (s: UserService) => s.removeLinkedAccount('o@example.com'), 'https://api.test/account/unlink', 'PUT', { email: 'o@example.com' }],
        ['getParticipants', (s: UserService) => s.getParticipants('race', '2024'), 'https://api.test/r/participants', 'POST', { slug: 'race', year: '2024' }],
        ['updateParticipant', (s: UserService) => s.updateParticipant('race', '2024', participant), 'https://api.test/r/participants/update', 'POST', { slug: 'race', year: '2024', participant }],
        ['addParticipant', (s: UserService) => s.addParticipant('race', '2024', participant), 'https://api.test/r/participants/add', 'POST', { slug: 'race', year: '2024', participant }],
    ])('%s sends the right request', async (_name, call, url, method, body) => {
        const fetch = mockFetch(jsonResponse(200, { ok: true }))
        const { userService } = await loadServices()

        const out = await call(userService)

        expect(out).toEqual({ data: { ok: true }, status: 200 })
        expect(requestOf(fetch)).toEqual({
            url,
            method,
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer access' },
        })
        expect(fetchBody(fetch)).toEqual(body)
    })

    it('gets every account without a body', async () => {
        const fetch = mockFetch(jsonResponse(200, { accounts: [] }))
        const { userService } = await loadServices()

        await userService.getAllAccounts()

        const req = requestOf(fetch)
        expect(req.url).toBe('https://accounts.test/account/all')
        expect(req.method).toBe('GET')
        expect((fetch.mock.calls[0][1] as RequestInit).body).toBeUndefined()
    })

    it('sends an empty body to getAPIKeys when email is null', async () => {
        const fetch = mockFetch(jsonResponse(200, { keys: [] }))
        const { userService } = await loadServices()

        await userService.getAPIKeys(null, 'results')

        expect(fetchBody(fetch)).toEqual({})
    })

    it('changeEmail logs the user out afterwards', async () => {
        const fetch = mockFetch(jsonResponse(200, {}), jsonResponse(200))
        const { userService, authenticationService } = await loadServices()

        await userService.changeEmail('old@example.com', 'new@example.com')

        expect(requestOf(fetch, 0).url).toBe('https://accounts.test/account/email')
        expect(fetchBody(fetch, 0)).toEqual({ old_email: 'old@example.com', new_email: 'new@example.com' })
        expect(requestOf(fetch, 1).url).toBe('https://accounts.test/account/logout')
        expect(authenticationService.currentUserValue).toBeNull()
    })

    it('changePassword keeps the user logged in, since the accounts API keeps this session', async () => {
        const fetch = mockFetch(jsonResponse(200, {}))
        const { userService, authenticationService } = await loadServices()

        await userService.changePassword('old', 'new', 'me@example.com')

        expect(fetch).toHaveBeenCalledTimes(1)
        expect(requestOf(fetch, 0).url).toBe('https://accounts.test/account/password')
        expect(fetchBody(fetch, 0)).toEqual({ old_password: 'old', new_password: 'new', email: 'me@example.com' })
        expect(authenticationService.currentUserValue).not.toBeNull()
    })
})

describe('token refresh', () => {
    it('refreshes an expired token and retries the request', async () => {
        const newTokens = { access_token: 'new-access', refresh_token: 'new-refresh' }
        const fetch = mockFetch(
            jsonResponse(401, { message: 'expired' }),
            jsonResponse(200, newTokens),
            jsonResponse(200, { account: { name: 'Me' } }),
        )
        const { userService, authenticationService } = await loadServices()

        const out = await userService.getAccountInfo('results')

        expect(out).toEqual({ data: { account: { name: 'Me' } }, status: 200 })
        expect(fetch).toHaveBeenCalledTimes(3)
        expect(requestOf(fetch, 1).url).toBe('https://accounts.test/account/refresh')
        expect(fetchBody(fetch, 1)).toEqual({ refresh_token: 'refresh' })
        // the retry uses the new access token
        expect(requestOf(fetch, 2).url).toBe('https://api.test/account')
        expect(requestOf(fetch, 2).headers.Authorization).toBe('Bearer new-access')
        expect(authenticationService.currentUserValue).toEqual(newTokens)
    })

    it('uses the one login for remote requests too', async () => {
        const newTokens = { access_token: 'new-access', refresh_token: 'x' }
        const fetch = mockFetch(
            jsonResponse(403, { message: 'forbidden' }),
            jsonResponse(200, newTokens),
            jsonResponse(200, { keys: [] }),
        )
        const { userService } = await loadServices()

        await userService.getAPIKeys('me@example.com', 'remote')

        expect(requestOf(fetch, 1).url).toBe('https://accounts.test/account/refresh')
        expect(fetchBody(fetch, 1)).toEqual({ refresh_token: 'refresh' })
        expect(requestOf(fetch, 2).url).toBe('https://remote.test/key')
        expect(requestOf(fetch, 2).headers.Authorization).toBe('Bearer new-access')
    })

    it('logs out when the refresh token is rejected', async () => {
        const fetch = mockFetch(
            jsonResponse(401, { message: 'expired' }),
            jsonResponse(401, { message: 'refresh expired' }),
            jsonResponse(200),
        )
        const { userService, authenticationService } = await loadServices()

        await expect(userService.getAccountInfo('results')).rejects.toMatchObject({ message: 'refresh expired', status: 401 })

        expect(requestOf(fetch, 2).url).toBe('https://accounts.test/account/logout')
        await vi.waitFor(() => expect(authenticationService.currentUserValue).toBeNull())
    })

    it('does not log out when an API still turns away a login the accounts API just refreshed', async () => {
        const newTokens = { access_token: 'new-access', refresh_token: 'new-refresh' }
        const fetch = mockFetch(
            jsonResponse(401, { message: 'Unauthorized Token' }),
            jsonResponse(200, newTokens),
            jsonResponse(401, { message: 'Unauthorized Token' }),
        )
        const { userService, authenticationService } = await loadServices()

        await expect(userService.getAccountInfo('remote')).rejects.toMatchObject({ message: 'Unauthorized Token', status: 401 })

        expect(fetch).toHaveBeenCalledTimes(3)
        expect(authenticationService.currentUserValue).toEqual(newTokens)
    })

    it('does not refresh on other errors', async () => {
        const fetch = mockFetch(jsonResponse(500, { message: 'Server Error' }))
        const { userService } = await loadServices()

        await expect(userService.getAccountInfo('results')).rejects.toMatchObject({ message: 'Server Error', status: 500 })
        expect(fetch).toHaveBeenCalledTimes(1)
    })

    it('does not refresh without a refresh token', async () => {
        localStorage.setItem('currentUser', JSON.stringify({ access_token: 'access', refresh_token: '' }))
        const fetch = mockFetch(jsonResponse(401, { message: 'expired' }))
        const { userService } = await loadServices()

        await expect(userService.getAccountInfo('results')).rejects.toMatchObject({ message: 'expired', status: 401 })
        expect(fetch).toHaveBeenCalledTimes(1)
    })
})
