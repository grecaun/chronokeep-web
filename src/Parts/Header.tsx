import logo from '/logo.png';
import { Link, useLocation } from 'react-router-dom';

import { authenticationService } from '../Auth/_services/authentication.service';
import { PageProps } from '../Interfaces/props';
import { useEffect, useRef, useState } from 'react';
import { useHeaderMenuItems } from '../helpers/headerMenuContext';

// matches is whether the window matches a media query, following it as the window changes size.
function useMatches(query: string): boolean {
  const media = () => typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
  const [matches, setMatches] = useState(() => media()?.matches ?? false);
  useEffect(() => {
    const list = media();
    if (list === null) {
      return;
    }
    setMatches(list.matches);
    const changed = () => setMatches(list.matches);
    list.addEventListener('change', changed);
    return () => list.removeEventListener('change', changed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return matches;
}

// Header is the bar at the top of every page. On a phone its links move into a pop-out behind the
// menu button. A page with its own links (the account page's sections) puts them in the pop-out
// under its link, and uses the pop-out wherever its own menu would otherwise move to the top of the
// page (below 850px). The pop-out closes on a click outside it, on Escape, and once a link is followed.
function Header(props: PageProps) {
  const page = props.page;
  const location = useLocation();
  const menuItems = useHeaderMenuItems();
  const popout = useMatches(menuItems.length > 0 ? '(max-width: 891px)' : '(max-width: 575px)');
  const [open, setOpen] = useState(false);
  // whether someone's logged in, following logins and logouts as they happen rather than only when
  // the page changes
  const [loggedIn, setLoggedIn] = useState(authenticationService.currentUserValue !== null);
  useEffect(() => {
    const watching = authenticationService.currentUser.subscribe(user => setLoggedIn(user !== null));
    return () => watching.unsubscribe();
  }, []);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [location, popout]);
  useEffect(() => {
    if (!open) {
      return;
    }
    const clicked = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!items.current?.contains(target) && !button.current?.contains(target)) {
        setOpen(false);
      }
    };
    const pressed = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('click', clicked);
    document.addEventListener('keydown', pressed);
    return () => {
      document.removeEventListener('click', clicked);
      document.removeEventListener('keydown', pressed);
    };
  }, [open]);

  let accountLink = <Link to={'/login'} className={page === "login" ? "nav-link active me-auto" : "nav-link me-auto"}>Login</Link>
  if (loggedIn) {
    accountLink = <Link to={'/logout'} className="nav-link me-auto">Logout</Link>
  }
  return (
    <nav className={'navbar navbar-light shadow-sm' + (popout ? ' ck-nav-popout' : ' navbar-expand-sm')}>
      <div className="container-lg lg-max-width">
        <Link className="navbar-brand align-items-center" to={'/'}><img src={logo} className="logo" alt="logo"/></Link>
        { popout &&
          <button ref={button} className="ck-menu-btn" type="button" aria-controls="navbarSupportedContent" aria-expanded={open}
            aria-label="Menu" title="Menu" onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>
        }
        <div ref={items} className={'collapse navbar-collapse ck-menu-popout' + (open ? ' show' : '')} id="navbarSupportedContent">
          <div className="navbar-nav">
            <Link to={'/'} className={page === "" ? "nav-link active" : "nav-link"}>Events</Link>
            { loggedIn &&
              <Link to={'/account'} className={page === "account" ? "nav-link active" : "nav-link"}>Account</Link>
            }
            {/* a page's own links, such as the account page's sections, only in the pop-out */}
            { popout && menuItems.length > 0 &&
              <div className="navbar-nav header-submenu">
                { menuItems.map(item => (
                  <Link key={item.path} to={item.path} className={'nav-link header-submenu-link' + (item.active ? ' active' : '')} aria-current={item.active ? 'page' : undefined}>
                    {item.name}
                  </Link>
                ))}
              </div>
            }
          </div>
          <div className="navbar-nav ms-auto ck-menu-end">
            {accountLink}
          </div>
        </div>
      </div>
    </nav>
  )
}

export default Header
