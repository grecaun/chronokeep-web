import { BehaviorSubject } from 'rxjs';
import { authHeader } from '../_helpers/auth-header';
import { handleResponseNoLogout } from '../_helpers/handle-response';
import { AuthTokens } from '../../Interfaces/types';
import { StatusError } from '../../Interfaces/responses';

// Logging in happens in the accounts API. Its tokens work on both results and remote, so there's one
// login for the whole site.
const ACCOUNTS_URL = import.meta.env.VITE_CHRONOKEEP_ACCOUNTS_URL;

// Remote used to have a login of its own. Its tokens don't work any more.
localStorage.removeItem('currentRemoteUser');

const currentUserSubject: BehaviorSubject<AuthTokens | null> = new BehaviorSubject<AuthTokens | null>(localStorage.getItem('currentUser') ? JSON.parse(localStorage.getItem('currentUser')!) as AuthTokens : null);

export const authenticationService = {
    login,
    refresh,
    logout,
    currentUser: currentUserSubject.asObservable(),
    get currentUserValue () { return currentUserSubject.value },
};

function saveTokens(data: unknown) {
    if (data !== null && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, 'access_token')) {
        const dta = data as AuthTokens
        localStorage.setItem('currentUser', JSON.stringify(dta));
        currentUserSubject.next(dta);
    }
}

function login(username: string, password: string) {
    const requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, password: password })
    };
    return fetch(ACCOUNTS_URL + 'account/login', requestOptions)
    .then(handleResponseNoLogout)
    .then(user => {
        saveTokens(user.data);
        return user.data;
    });
}

// The refresh running now, if there is one.
let refreshing: Promise<unknown> | undefined = undefined;

// How many times the user has logged out. A refresh that was sent before a logout finishes after it,
// and its tokens would log the user back in, so it checks this didn't change before saving them.
let logouts = 0;

function refresh(token: string) {
    // Several requests can find the token expired at once. The server only takes each refresh token
    // once, so the second refresh would fail and log the user out. They all wait on one refresh instead.
    if (refreshing) {
        return refreshing;
    }
    const requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token })
    };
    const started = logouts;
    const request = fetch(ACCOUNTS_URL + 'account/refresh', requestOptions)
    .then(handleResponseNoLogout)
    .then(user => {
        if (started !== logouts) {
            throw new StatusError("logged out", 401);
        }
        saveTokens(user.data);
        return user.data;
    })
    .finally(() => {
        refreshing = undefined;
    });
    refreshing = request;
    return request;
}

function logout() {
    const currentUser = currentUserSubject.value;
    if (!currentUser) {
        return Promise.reject(new StatusError("unknown user", 401))
    }
    const requestOptions = {
        method: 'POST',
        headers: authHeader(currentUser)
    };
    // Forget the tokens first, so the user is logged out here even if the server can't be reached.
    logouts++;
    localStorage.removeItem('currentUser');
    currentUserSubject.next(null);
    // let the accounts API know the user wants to log out, which ends this session only
    return fetch(ACCOUNTS_URL + 'account/logout', requestOptions);
}
