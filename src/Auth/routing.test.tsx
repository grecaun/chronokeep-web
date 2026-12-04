import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const tokens = { access_token: 'access', refresh_token: 'refresh' }

// The auth service reads localStorage at import, so each test gets fresh modules.
beforeEach(() => {
    vi.resetModules()
    localStorage.clear()
})

function ShowFrom() {
    const location = useLocation()
    return <div>login page from {(location.state as { from?: string } | null)?.from}</div>
}

async function renderPrivate(path: string) {
    const { PrivateRoute } = await import('./PrivateRoute')
    render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path='/account' element={<PrivateRoute />}>
                    <Route index element={<div>secret page</div>} />
                    <Route path=':section' element={<div>secret section</div>} />
                </Route>
                <Route path='/login' element={<ShowFrom />} />
            </Routes>
        </MemoryRouter>
    )
}

describe('PrivateRoute', () => {
    it('sends a logged out user to the login, remembering where they were going', async () => {
        await renderPrivate('/account/remote')
        expect(screen.getByText('login page from /account/remote')).toBeInTheDocument()
    })

    it('shows the page when the user is logged in', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        await renderPrivate('/account')
        expect(screen.getByText('secret page')).toBeInTheDocument()
    })

    it('ignores an old remote login', async () => {
        localStorage.setItem('currentRemoteUser', JSON.stringify(tokens))
        await renderPrivate('/account/remote')
        expect(screen.getByText('login page from /account/remote')).toBeInTheDocument()
    })
})

describe('Header', () => {
    async function renderHeader(page: string) {
        const { default: Header } = await import('../Parts/Header')
        render(
            <MemoryRouter>
                <Header page={page} />
            </MemoryRouter>
        )
    }

    it('shows login and hides account when logged out', async () => {
        await renderHeader('')
        expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login')
        expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Events' })).toHaveClass('active')
    })

    it('shows logout and account when logged in', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        await renderHeader('account')
        expect(screen.getByRole('link', { name: 'Logout' })).toHaveAttribute('href', '/logout')
        expect(screen.getByRole('link', { name: 'Account' })).toHaveClass('active')
        expect(screen.getByRole('link', { name: 'Events' })).not.toHaveClass('active')
    })
})
