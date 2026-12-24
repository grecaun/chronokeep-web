import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

    it('switches to login as soon as the user logs out, without the page changing', async () => {
        localStorage.setItem('currentUser', JSON.stringify(tokens))
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 200 })))
        await renderHeader('')
        const { authenticationService } = await import('./_services/authentication.service')
        expect(screen.getByRole('link', { name: 'Logout' })).toBeInTheDocument()

        await authenticationService.logout()

        expect(await screen.findByRole('link', { name: 'Login' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument()
    })

    describe('pop-out menu', () => {
        // the window is as narrow as the widest query given here
        function narrowerThan(width: number) {
            vi.stubGlobal('matchMedia', (query: string) => ({
                matches: width <= Number(/max-width: (\d+)px/.exec(query)?.[1] ?? 0),
                addEventListener: () => {},
                removeEventListener: () => {},
            }))
        }

        async function renderWithMenu(items: { path: string, name: string, active: boolean }[]) {
            localStorage.setItem('currentUser', JSON.stringify(tokens))
            const { default: Header } = await import('../Parts/Header')
            const { HeaderMenuProvider } = await import('../Parts/HeaderMenu')
            const { useHeaderMenu } = await import('../helpers/headerMenuContext')
            function Page() {
                useHeaderMenu(items)
                return <div>page</div>
            }
            render(
                <MemoryRouter>
                    <HeaderMenuProvider>
                        <Header page="account" />
                        <Page />
                    </HeaderMenuProvider>
                </MemoryRouter>
            )
        }

        const sections = [
            { path: '/account/profile', name: 'Profile', active: false },
            { path: '/account/results', name: 'Results', active: true },
        ]

        it("puts the links and a page's own links behind the menu button, and closes on Escape or a click outside", async () => {
            narrowerThan(700)
            await renderWithMenu(sections)

            const menu = screen.getByRole('button', { name: 'Menu' })
            const links = document.getElementById('navbarSupportedContent')!
            expect(links).not.toHaveClass('show')
            expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('aria-current', 'page')
            await userEvent.click(menu)
            expect(links).toHaveClass('show')
            expect(menu).toHaveAttribute('aria-expanded', 'true')
            await userEvent.keyboard('{Escape}')
            expect(links).not.toHaveClass('show')
            await userEvent.click(menu)
            await userEvent.click(screen.getByText('page'))
            await waitFor(() => expect(links).not.toHaveClass('show'))
        })

        it("keeps the links in the bar below 850px on a page without its own links", async () => {
            narrowerThan(700)
            await renderWithMenu([])
            expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull()
            expect(screen.getByRole('navigation')).toHaveClass('navbar-expand-sm')
        })

        it('keeps the links in the bar on a wide window', async () => {
            narrowerThan(1000)
            await renderWithMenu(sections)
            expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull()
            expect(screen.queryByRole('link', { name: 'Profile' })).toBeNull()
        })
    })
})
