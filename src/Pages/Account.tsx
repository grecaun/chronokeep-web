import { Link, Navigate, useParams } from 'react-router-dom';
import { MyAccountLoader } from '../loaders/account';
import AccountInfo from '../Parts/AccountInfo';
import ErrorMsg from '../Parts/ErrorMsg';
import Loading from '../Parts/Loading';
import ManageAccounts from '../Parts/ManageAccounts';
import ServiceAccount from '../Parts/ServiceAccount';
import AccountEvents from '../Parts/AccountEvents';
import { accessType, canUse, serviceNames, services } from '../helpers/access';
import { Service, UserAccount } from '../Interfaces/types';
import { useHeaderMenu } from '../helpers/headerMenuContext';
import { useFeature } from '../helpers/features';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

// shows is true for an API the account can use and that's working. Remote is hidden when it isn't
// working, such as on a test server where it isn't set up with the accounts API.
function shows(account: UserAccount, service: Service, remoteWorking: boolean): boolean {
    let output = canUse(account, service);
    if ('remote' === service && remoteWorking === false) {
        output = false;
    }
    return output;
}

// registrationOnly is true for accounts that can only check people in for the accounts they're
// linked to, so the registration part is all they see.
function registrationOnly(account: UserAccount): boolean {
    return accessType(account, 'results') === 'registration';
}

// sections lists the parts of the account page this account can see, in menu order.
function sections(account: UserAccount, remoteWorking: boolean): { path: string, name: string }[] {
    if (registrationOnly(account)) {
        return [{ path: 'registration', name: 'Registration' }];
    }
    const output = [{ path: 'profile', name: 'Profile' }];
    // events and registration sit just above results, so the two APIs stay next to each other
    if (canUse(account, 'results')) {
        output.push({ path: 'events', name: 'Events' });
        output.push({ path: 'registration', name: 'Registration' });
    }
    for (const service of services) {
        if (shows(account, service, remoteWorking)) {
            output.push({ path: service, name: serviceNames[service] });
        }
    }
    if (account.type === 'admin' || canLink(account)) {
        output.push({ path: 'accounts', name: 'Accounts' });
    }
    return output;
}

// canLink is true for accounts that can link other accounts to theirs on results.
function canLink(account: UserAccount): boolean {
    const results = accessType(account, 'results');
    return results === 'admin' || results === 'paid';
}

// Account is the logged in account's page. A menu card down the side switches between the profile (name,
// email and password, which every API shares), what results and remote keep for the account, and for
// admins the list of every account. Registration accounts only get the registration part, with no menu.
function Account() {
    const params = useParams();
    const { state } = MyAccountLoader();
    const remoteWorking = useFeature('remote', state.account !== null && canUse(state.account, 'remote'));
    const available = state.account === null ? [] : sections(state.account, remoteWorking);
    const onlyRegistration = state.account !== null && registrationOnly(state.account);
    // Without a section, open the first API the account can use, or its profile.
    let fallback: string = services.find(service => state.account !== null && shows(state.account, service, remoteWorking)) ?? 'profile';
    if (onlyRegistration === true) {
        fallback = 'registration';
    }
    const section = params.section ?? fallback;
    // on a phone the sections are in the header's menu instead of the menu on the page, and there's no
    // menu at all with only one section
    const menu = available.length > 1 ? available : [];
    useHeaderMenu(menu.map(s => ({ path: `/account/${s.path}`, name: s.name, active: s.path === section })));

    useDocumentTitle(state.error === true ? null : `Chronokeep - Account`);
    if (state.error === true && [401, 403].indexOf(state.status) !== -1) {
        return <Navigate to={'/login'} state={{ from: '/account' }} />
    }
    if (state.error === true) {
        return (
            <ErrorMsg status={state.status} message={state.message} />
        )
    }
    if (state.loading === true || state.account === null) {
        return (
            <Loading />
        )
    }
    const account = state.account;
    if (!available.some(s => s.path === section)) {
        return <Navigate to={'/account'} replace />
    }
    if (onlyRegistration === true) {
        return (
            <div className="account-layout">
                <div className="account-content">
                    <AccountEvents part='registration' />
                </div>
            </div>
        );
    }
    return (
        <div className="account-layout">
            <nav className="account-menu card chronokeep-card" aria-label="Account">
                <div className="card-header chronokeep-card-header account-menu-name">{account.name}</div>
                { available.map(s => (
                    <Link key={s.path} to={`/account/${s.path}`} className={'account-menu-link' + (s.path === section ? ' active' : '')} aria-current={s.path === section ? 'page' : undefined}>
                        {s.name}
                    </Link>
                ))}
            </nav>
            <div className="account-content">
                { section === 'profile' &&
                    <AccountInfo account={account} />
                }
                { section === 'results' &&
                    <ServiceAccount service='results' key='results' />
                }
                { section === 'events' &&
                    <AccountEvents part='events' key='events' />
                }
                { section === 'registration' &&
                    <AccountEvents part='registration' key='registration' />
                }
                { section === 'remote' &&
                    <ServiceAccount service='remote' key='remote' />
                }
                { section === 'accounts' &&
                    <ManageAccounts me={account} isAdmin={account.type === 'admin'} />
                }
            </div>
        </div>
    );
}

export default Account;
