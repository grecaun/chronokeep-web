import { BehaviorSubject } from 'rxjs';
import { authHeader } from '../_helpers/auth-header';
import { handleResponseNoLogout } from '../_helpers/handle-response';
import { AuthTokens } from '../../Interfaces/types';
import { StatusError } from '../../Interfaces/responses';

const currentUserSubject: BehaviorSubject<AuthTokens | null> = new BehaviorSubject<AuthTokens | null>(localStorage.getItem('currentUser') ? JSON.parse(localStorage.getItem('currentUser')!) as AuthTokens : null);
const currentRemoteUserSubject: BehaviorSubject<AuthTokens | null> = new BehaviorSubject<AuthTokens | null>(localStorage.getItem('currentRemoteUser') ? JSON.parse(localStorage.getItem('currentRemoteUser')!) as AuthTokens : null);
const API_URL = import.meta.env.VITE_CHRONOKEEP_API_URL;
const REMOTE_URL = import.meta.env.VITE_CHRONOKEEP_REMOTE_URL;

export const authenticationService = {
    login,
    refresh,
    logout,
    currentUser: currentUserSubject.asObservable(),
    get currentUserValue () { return currentUserSubject.value },
    currentRemoteUser: currentRemoteUserSubject.asObservable(),
    get currentRemoteUserValue() { return currentRemoteUserSubject.value }
};

function login(username: string, password: string, auth: string = "API") {
    const requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, password: password })
    };
    const url = auth === "REMOTE" ? REMOTE_URL : API_URL;
    const storageUser = auth === "REMOTE" ? 'currentRemoteUser' : 'currentUser';
    return fetch(url + 'account/login', requestOptions)
    .then(handleResponseNoLogout)
    .then(user => {
        if (Object.prototype.hasOwnProperty.call(user.data, 'access_token')) {
            const dta = user.data as AuthTokens
            localStorage.setItem(storageUser, JSON.stringify(dta));
            if (auth === "REMOTE") {
                currentRemoteUserSubject.next(dta);
            } else {
                currentUserSubject.next(dta);
            }
        }
        return user.data;
    });
}

// The refresh running for each kind of login, if there is one.
const refreshing: { [auth: string]: Promise<unknown> | undefined } = {};

function refresh(token: string, auth: string = "API") {
    // Several requests can find the token expired at once. The server only takes each refresh token
    // once, so the second refresh would fail and log the user out. They all wait on one refresh instead.
    const running = refreshing[auth];
    if (running) {
        return running;
    }
    const requestOptions = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token })
    };
    const url = auth === "REMOTE" ? REMOTE_URL : API_URL;
    const storageUser = auth === "REMOTE" ? 'currentRemoteUser' : 'currentUser';
    const request = fetch(url + 'account/refresh', requestOptions)
    .then(handleResponseNoLogout)
    .then(user => {
        if (Object.prototype.hasOwnProperty.call(user.data, 'access_token')) {
            const dta = user.data as AuthTokens
            localStorage.setItem(storageUser, JSON.stringify(dta));
            if (auth === "REMOTE") {
                currentRemoteUserSubject.next(dta);
            } else {
                currentUserSubject.next(dta);
            }
        }
        return user.data;
    })
    .finally(() => {
        refreshing[auth] = undefined;
    });
    refreshing[auth] = request;
    return request;
}

function logout(auth: string) {
    let currentUser = currentUserSubject.value;
    let url = API_URL;
    let storageUser = 'currentUser';
    if (auth === "REMOTE") {
        currentUser = currentRemoteUserSubject.value;
        url = REMOTE_URL;
        storageUser = 'currentRemoteUser';
    }
    if (!currentUser) {
        return Promise.reject(new StatusError("unknown user", 401))
    }
    const requestOptions = {
        method: 'POST',
        headers: authHeader(currentUser)
    };
    // Forget the tokens first, so the user is logged out here even if the server can't be reached.
    localStorage.removeItem(storageUser);
    if (auth === "REMOTE") {
        currentRemoteUserSubject.next(null);
    } else {
        currentUserSubject.next(null);
    }
    // let the API know the user wants to log out
    return fetch(url + 'account/logout', requestOptions);
}