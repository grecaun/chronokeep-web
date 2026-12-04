import { Service, UserAccount } from "../Interfaces/types";

// services are the APIs an account can be given access to, in the order they're shown.
export const services: Service[] = ['results', 'remote'];

export const serviceNames: { [service in Service]: string } = {
    results: 'Results',
    remote: 'Remote',
};

// accessTypes are the types an account can have on each API.
export const accessTypes: { [service in Service]: { value: string, text: string }[] } = {
    results: [
        { value: 'registration', text: 'Registration' },
        { value: 'free', text: 'Free' },
        { value: 'paid', text: 'Paid' },
        { value: 'admin', text: 'Admin' },
    ],
    remote: [
        { value: 'free', text: 'Free' },
        { value: 'paid', text: 'Paid' },
        { value: 'admin', text: 'Admin' },
    ],
};

// accessType returns the account's type on an API, or an empty string if it can't use it. Admins are
// admins on every API.
export function accessType(account: UserAccount, service: Service): string {
    if (account.type === 'admin') {
        return 'admin';
    }
    return account.access?.[service] ?? '';
}

export function canUse(account: UserAccount, service: Service): boolean {
    return accessType(account, service) !== '';
}
