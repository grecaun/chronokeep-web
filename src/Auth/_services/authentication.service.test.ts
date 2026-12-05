import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchBody, jsonResponse, mockFetch } from '../../test/helpers'

const tokens = { access_token: 'access', refresh_token: 'refresh' }

// The service reads localStorage when the module loads, so load a fresh copy each test.
async function loadService() {
    vi.resetModules()
    const mod = await import('./authentication.service')
    return mod.authenticationService
}

beforeEach(() => {
    localStorage.clear()
})

describe('authenticationService initial state', () => {
    it('starts logged out with empty storage', async () => {
        const svc = await loadService()
        expect(svc.currentUserValue).toBeNull()
    })

    it('restores the user from localStorage', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        const svc = await loadService()
        expect(svc.currentUserValue).toEqual(tokens)
    })

    it('forgets the old remote login, whose tokens no longer work', async () => {
        localStorage.setItem('currentRemoteUser', JSON.stringify(tokens))
        await loadService()
        expect(localStorage.getItem('currentRemoteUser')).toBeNull()
    })
})

describe('login', () => {
    it('posts credentials to the accounts API and stores the tokens', async () => {
        const fetch = mockFetch(jsonResponse(200, tokens))
        const svc = await loadService()
        const seen: unknown[] = []
        svc.currentUser.subscribe(u => seen.push(u))

        const out = await svc.login('me@example.com', 'pw')

        expect(out).toEqual(tokens)
        expect(fetch.mock.calls[0][0]).toBe('https://accounts.test/account/login')
        expect(fetchBody(fetch)).toEqual({ email: 'me@example.com', password: 'pw' })
        expect(JSON.parse(localStorage.getItem('currentUser')!)).toEqual(tokens)
        expect(svc.currentUserValue).toEqual(tokens)
        expect(seen).toEqual([null, tokens])
    })

    it('does not store anything when the response has no token', async () => {
        mockFetch(jsonResponse(200, { message: 'weird' }))
        const svc = await loadService()

        const out = await svc.login('me@example.com', 'pw')

        expect(out).toEqual({ message: 'weird' })
        expect(localStorage.getItem('currentUser')).toBeNull()
        expect(svc.currentUserValue).toBeNull()
    })

    it('rejects on bad credentials', async () => {
        mockFetch(jsonResponse(401, { message: 'Invalid Credentials' }))
        const svc = await loadService()

        await expect(svc.login('me@example.com', 'bad')).rejects.toMatchObject({ message: 'Invalid Credentials', status: 401 })
        expect(svc.currentUserValue).toBeNull()
    })
})

describe('refresh', () => {
    it('sends the refresh token and replaces the stored tokens', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        const newTokens = { access_token: 'new', refresh_token: 'new-refresh' }
        const fetch = mockFetch(jsonResponse(200, newTokens))
        const svc = await loadService()

        await svc.refresh('refresh')

        expect(fetch.mock.calls[0][0]).toBe('https://accounts.test/account/refresh')
        expect(fetchBody(fetch)).toEqual({ refresh_token: 'refresh' })
        expect(svc.currentUserValue).toEqual(newTokens)
        expect(JSON.parse(localStorage.getItem('currentUser')!)).toEqual(newTokens)
    })

    it('sends one refresh when several requests need it at once', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        const newTokens = { access_token: 'new', refresh_token: 'new-refresh' }
        const fetch = mockFetch(jsonResponse(200, newTokens), jsonResponse(200, tokens))
        const svc = await loadService()

        const out = await Promise.all([svc.refresh('refresh'), svc.refresh('refresh'), svc.refresh('refresh')])

        expect(fetch).toHaveBeenCalledTimes(1)
        expect(out).toEqual([newTokens, newTokens, newTokens])
        expect(svc.currentUserValue).toEqual(newTokens)
    })

    it('refreshes again once the last refresh is done', async () => {
        const fetch = mockFetch(jsonResponse(200, tokens), jsonResponse(401, { message: 'no' }), jsonResponse(200, tokens))
        const svc = await loadService()

        await svc.refresh('refresh')
        await expect(svc.refresh('refresh')).rejects.toBeTruthy()
        await svc.refresh('refresh')

        expect(fetch).toHaveBeenCalledTimes(3)
    })
})

describe('refresh and logout', () => {
    it('does not log back in when a refresh sent before logging out finishes after', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        let answer: (r: Response) => void = () => {}
        const fetch = vi.fn()
            .mockReturnValueOnce(new Promise<Response>(resolve => { answer = resolve }))
            .mockResolvedValueOnce(jsonResponse(200))
        vi.stubGlobal('fetch', fetch)
        const svc = await loadService()

        const refreshing = svc.refresh('refresh')
        await svc.logout()
        answer(jsonResponse(200, { access_token: 'new', refresh_token: 'new-refresh' }))

        await expect(refreshing).rejects.toMatchObject({ status: 401 })
        expect(svc.currentUserValue).toBeNull()
        expect(localStorage.getItem('currentUser')).toBeNull()
    })
})

describe('logout', () => {
    it('rejects when nobody is logged in', async () => {
        const fetch = mockFetch()
        const svc = await loadService()

        await expect(svc.logout()).rejects.toMatchObject({ message: 'unknown user', status: 401 })
        expect(fetch).not.toHaveBeenCalled()
    })

    it('tells the accounts API and clears the stored user', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        const fetch = mockFetch(jsonResponse(200))
        const svc = await loadService()

        const res = await svc.logout()

        expect(res.status).toBe(200)
        expect(fetch.mock.calls[0][0]).toBe('https://accounts.test/account/logout')
        const opts = fetch.mock.calls[0][1] as RequestInit
        expect(opts.headers).toMatchObject({ Authorization: 'Bearer access' })
        expect(localStorage.getItem('currentUser')).toBeNull()
        expect(svc.currentUserValue).toBeNull()
    })

    it('clears the stored user even if the server returns an error status', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        mockFetch(jsonResponse(500, { message: 'oops' }))
        const svc = await loadService()

        const res = await svc.logout()

        expect(res.status).toBe(500)
        expect(localStorage.getItem('currentUser')).toBeNull()
        expect(svc.currentUserValue).toBeNull()
    })

    it('clears the stored user even if the server cannot be reached', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        mockFetch(new Error('network down'))
        const svc = await loadService()

        await expect(svc.logout()).rejects.toThrow('network down')

        expect(localStorage.getItem('currentUser')).toBeNull()
        expect(svc.currentUserValue).toBeNull()
    })
})
