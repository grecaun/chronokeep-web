import { authHeader } from '../_helpers/auth-header';
import { handleResponseNoLogout } from '../_helpers/handle-response';
import { authenticationService } from './authentication.service';
import { Event, Key, Participant, Service } from '../../Interfaces/types';
import { ErrorWithStatus } from '../../Interfaces/responses';

export const userService = {
    getAPIKeys,
    deleteAPIKey,
    addAPIKey,
    updateAPIKey,
    getAccountInfo,
    getMyAccount,
    getAllAccounts,
    updateAccountInfo,
    addAccount,
    setAccess,
    lockAccount,
    unlockAccount,
    deleteAccount,
    changeEmail,
    changePassword,
    setPassword,
    getParticipants,
    updateParticipant,
    addParticipant,
    addLinkedAccount,
    getAccountLinks,
    linkAccount,
    removeLinkedAccount,
    getEventsWithYears,
    updateEvent,
    updateEventYear,
};

const API_URL = import.meta.env.VITE_CHRONOKEEP_API_URL;
const REMOTE_URL = import.meta.env.VITE_CHRONOKEEP_REMOTE_URL;
const ACCOUNTS_URL = import.meta.env.VITE_CHRONOKEEP_ACCOUNTS_URL;

function serviceURL(service: Service) {
    return service === 'remote' ? REMOTE_URL : API_URL;
}

// the backbone of the authentication protocols
// checks if our token has expired and refreshes as necessary
function fetchWithRefresh(url: string, requestOptions: RequestInit) {
    return fetch(url, requestOptions).then(handleResponseNoLogout)
        .then(
            // if we found data, return it
            data => {
                return data;
            },
            // if there's an error, our token might have expired, try refreshing it
            error => {
                if (Object.prototype.hasOwnProperty.call(error, 'status')) {
                    const err = error as ErrorWithStatus
                    // only try to refresh the token if we're given a 401 unauthorized or 403 forbidden response
                    if ([401, 403].indexOf(err.status) !== -1) {
                        const currentUser = authenticationService.currentUserValue;
                        // send a refresh request if the token is set
                        if (currentUser && currentUser.refresh_token) {
                            return authenticationService.refresh(currentUser.refresh_token)
                                .then(
                                    // if we get data back then send our request again
                                    // the accounts API just took the login, so if the request is still
                                    // turned away the API it went to is the problem, not the login
                                    () => {
                                        requestOptions.headers = authHeader(authenticationService.currentUserValue!);
                                        return fetch(url, requestOptions).then(
                                            (response) => {
                                                return handleResponseNoLogout(response)
                                            });
                                    },
                                    // if there was an error return the error
                                    error => {
                                        if (Object.prototype.hasOwnProperty.call(error, 'status')) {
                                            const err = error as ErrorWithStatus
                                            // log out the user if unauthorized or forbidden is returned
                                            if ([401, 403].indexOf(err.status) !== -1) {
                                                authenticationService.logout().catch(()=>{});
                                            }
                                        }
                                        throw error;
                                    }
                                )
                        }
                    }
                }
                throw error;
            }
        );
}

function send(url: string, method: string, body?: unknown) {
    const requestOptions: RequestInit = {
        method: method,
        headers: authHeader(authenticationService.currentUserValue!),
    };
    if (body !== undefined) {
        requestOptions.body = JSON.stringify(body);
    }
    return fetchWithRefresh(url, requestOptions);
}

/*
 * Key functions, for results or remote.
 */

function getAPIKeys(email: string | null, service: Service) {
    return send(serviceURL(service) + 'key', 'POST', email !== null ? { email: email } : {});
}

function deleteAPIKey(value: string, service: Service) {
    return send(serviceURL(service) + 'key/delete', 'DELETE', { key: value });
}

function updateAPIKey(key: Key, service: Service) {
    return send(serviceURL(service) + 'key/update', 'PUT', { key: key });
}

function addAPIKey(key: Key, service: Service) {
    return send(serviceURL(service) + 'key/add', 'POST', { key: key });
}

/*
 * Account functions.
 */

// getAccountInfo gets what results or remote has for the account: its keys, and on results its
// events and linked accounts.
function getAccountInfo(service: Service) {
    return send(serviceURL(service) + 'account', 'POST', {});
}

// getMyAccount gets the logged in account from the accounts API, with the APIs it can use.
function getMyAccount() {
    return send(ACCOUNTS_URL + 'account', 'POST', {});
}

// getAllAccounts gets every account, for admins.
function getAllAccounts() {
    return send(ACCOUNTS_URL + 'account/all', 'GET');
}

function updateAccountInfo(name: string, email: string, type: string) {
    return send(ACCOUNTS_URL + 'account/update', 'PUT', { account: { name: name, email: email, type: type } });
}

// addAccount adds an account. type is admin or user; access holds its type on each API it can use.
function addAccount(name: string, email: string, type: string, password: string, access: { [service: string]: string }) {
    return send(ACCOUNTS_URL + 'account/add', 'POST', { account: { name: name, email: email, type: type, access: access }, password: password });
}

// setAccess sets an account's type on an API. An empty type takes its access away.
function setAccess(email: string, service: Service, type: string) {
    return send(ACCOUNTS_URL + 'account/access', 'PUT', { email: email, service: service, type: type });
}

// lockAccount locks an account until an admin unlocks it.
function lockAccount(email: string) {
    return send(ACCOUNTS_URL + 'account/lock', 'POST', { email: email });
}

function unlockAccount(email: string) {
    return send(ACCOUNTS_URL + 'account/unlock', 'POST', { email: email });
}

function deleteAccount(email: string) {
    return send(ACCOUNTS_URL + 'account/delete', 'DELETE', { email: email });
}

// changePassword changes the password of the account that's logged in. The accounts API logs it out
// everywhere else, but not here.
function changePassword(oldPassword: string, newPassword: string, email: string) {
    return send(ACCOUNTS_URL + 'account/password', 'PUT', { old_password: oldPassword, new_password: newPassword, email: email });
}

// setPassword lets an admin give another account a new password. That account is logged out
// everywhere, but the admin stays logged in.
function setPassword(email: string, newPassword: string) {
    return send(ACCOUNTS_URL + 'account/password', 'PUT', { new_password: newPassword, email: email });
}

function changeEmail(oldEmail: string, newEmail: string) {
    return send(ACCOUNTS_URL + 'account/email', 'PUT', { old_email: oldEmail, new_email: newEmail })
        .then(() => {
            return authenticationService.logout();
        });
}

// getAccountLinks gets every link between two accounts on results, for admins.
function getAccountLinks() {
    return send(API_URL + 'account/links', 'GET');
}

// addLinkedAccount makes a registration account on results that's linked to yours.
function addLinkedAccount(name: string, email: string, password: string) {
    return send(API_URL + 'account/link/add', 'POST', { name: name, email: email, password: password });
}

// linkAccount links a registration account on results to yours.
function linkAccount(email: string) {
    return send(API_URL + 'account/link', 'PUT', { email: email });
}

function removeLinkedAccount(email: string) {
    return send(API_URL + 'account/unlink', 'PUT', { email: email });
}

/*
 * Event functions
 */

// getEventsWithYears gets the account's events, each with every one of its years.
function getEventsWithYears() {
    return send(API_URL + 'r/event/years', 'POST', {});
}

// updateEvent saves an event's details. The slug says which event it is, so it can't be changed.
function updateEvent(event: Event) {
    return send(API_URL + 'r/event/update', 'PUT', { event: event });
}

// updateEventYear saves the details of one year of an event. dateTime is an RFC 3339 time.
function updateEventYear(slug: string, year: string, dateTime: string, daysAllowed: number, rankingType: string) {
    return send(API_URL + 'r/event-year/update', 'PUT', {
        slug: slug,
        event_year: { year: year, date_time: dateTime, days_allowed: daysAllowed, ranking_type: rankingType },
    });
}

/*
 * Participant functions
 */

// updatedAfter limits the participants to those changed at or after that time (unix seconds)
function getParticipants(slug: string, year: string, updatedAfter?: number) {
    const currentUser = authenticationService.currentUserValue;
    const url = API_URL;
    const requestOptions = {
        method: 'POST',
        body: JSON.stringify({ slug: slug, year: year, updated_after: updatedAfter }),
        headers: authHeader(currentUser!),
    }
    return fetchWithRefresh(url + 'r/participants', requestOptions);
}

// updatedAfter asks for everyone changed at or after that time (unix seconds) in the response as well
function updateParticipant(slug: string, year: string, participant: Participant, updatedAfter?: number) {
    const currentUser = authenticationService.currentUserValue;
    const url = API_URL;
    const requestOptions = {
        method: 'POST',
        headers: authHeader(currentUser!),
        body: JSON.stringify({ slug: slug, year: year, participant: participant, updated_after: updatedAfter })
    }
    return fetchWithRefresh(url + 'r/participants/update', requestOptions);
}

// updatedAfter asks for everyone changed at or after that time (unix seconds) in the response as well
function addParticipant(slug: string, year: string, participant: Participant, updatedAfter?: number) {
    const currentUser = authenticationService.currentUserValue;
    const url = API_URL;
    const requestOptions = {
        method: 'POST',
        headers: authHeader(currentUser!),
        body: JSON.stringify({ slug: slug, year: year, participant: participant, updated_after: updatedAfter })
    }
    return fetchWithRefresh(url + 'r/participants/add', requestOptions);

}