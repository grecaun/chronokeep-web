import { useEffect, useState } from "react";
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus, GetAccountLinksResponse, GetAccountResponse, GetAllUserAccountsResponse, GetUserAccountResponse } from "../Interfaces/responses";
import { AccountPageState, AccountsListState, MyAccountState } from "../Interfaces/states";
import { Key, Service, UserAccount } from "../Interfaces/types";

// MyAccountLoader gets the logged in account from the accounts API, which says which APIs it can use.
export function MyAccountLoader(): { state: MyAccountState, setState: React.Dispatch<React.SetStateAction<MyAccountState>> } {
    const [state, setState] = useState<MyAccountState>({
        page: 'account',
        account: null,
        status: 0,
        loading: true,
        error: false,
        message: null,
    });
    useEffect(() => {
        const fetchAccount = async () => {
            const update: Partial<MyAccountState> = {};
            await userService.getMyAccount().then(
                data => {
                    update.status = data.status;
                    if (data.data !== null && Object.prototype.hasOwnProperty.call(data.data, 'account')) {
                        update.account = (data.data as GetUserAccountResponse).account;
                    } else {
                        update.error = true;
                        update.message = data.data !== null ? (data.data as ErrorResponse).message : null;
                    }
                    update.loading = false;
                },
                error => {
                    if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                        const err = error as ErrorWithStatus
                        update.message = err.message;
                        update.status = err.status;
                    }
                    update.error = true;
                });
            setState(prev => ({ ...prev, ...update }));
        };
        fetchAccount().catch(() => {});
    }, []);
    return { state, setState };
}

// AccountsListLoader gets the accounts for the Accounts section. Admins get every account, and who
// each linked account is linked to. Everyone else gets the accounts linked to theirs.
export function AccountsListLoader(isAdmin: boolean): { state: AccountsListState, reload: () => void } {
    const [state, setState] = useState<AccountsListState>({
        page: 'accounts',
        accounts: [],
        links: {},
        linksFailed: false,
        status: 0,
        loading: true,
        error: false,
        message: null,
    });
    const [count, setCount] = useState(0);
    useEffect(() => {
        const failed = (update: Partial<AccountsListState>) => (error: unknown) => {
            if (error !== null && typeof error === 'object' && Object.prototype.hasOwnProperty.call(error, 'message')) {
                const err = error as ErrorWithStatus
                update.message = err.message;
                update.status = err.status;
            }
            update.error = true;
        };
        const fetchAccounts = async () => {
            const update: Partial<AccountsListState> = { loading: false, error: false, linksFailed: false };
            if (isAdmin) {
                await userService.getAllAccounts().then(
                    data => {
                        update.status = data.status;
                        if (data.data !== null && Object.prototype.hasOwnProperty.call(data.data, 'accounts')) {
                            const accounts = (data.data as GetAllUserAccountsResponse).accounts ?? [];
                            update.accounts = [...accounts].sort((a, b) => a.name.localeCompare(b.name));
                        }
                    },
                    failed(update));
                // the list still shows if results can't say which accounts are linked, with a note
                await userService.getAccountLinks().then(
                    data => {
                        const links: { [email: string]: string[] } = {};
                        if (data.data !== null && Object.prototype.hasOwnProperty.call(data.data, 'links')) {
                            for (const link of (data.data as GetAccountLinksResponse).links ?? []) {
                                links[link.sub] = [...(links[link.sub] ?? []), link.main];
                            }
                        }
                        update.links = links;
                    },
                    () => {
                        update.links = {};
                        update.linksFailed = true;
                    });
            } else {
                await userService.getAccountInfo('results').then(
                    data => {
                        update.status = data.status;
                        if (data.data !== null && Object.prototype.hasOwnProperty.call(data.data, 'account')) {
                            const response = data.data as GetAccountResponse
                            const accounts: UserAccount[] = [];
                            const links: { [email: string]: string[] } = {};
                            for (const linked of response.linked ?? []) {
                                accounts.push({ id: 0, name: linked.name, email: linked.email, type: 'user', locked: false, access: { results: linked.type } });
                                links[linked.email] = [response.account.email];
                            }
                            update.accounts = accounts.sort((a, b) => a.name.localeCompare(b.name));
                            update.links = links;
                        }
                    },
                    failed(update));
            }
            setState(prev => ({ ...prev, ...update }));
        };
        fetchAccounts().catch(() => {});
    }, [count, isAdmin]);
    return { state, reload: () => setCount(c => c + 1) };
}

// AccountLoader gets what results or remote keeps for the logged in account: its keys, and on
// results its events and linked accounts.
export function AccountLoader(page: Service): { state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>> } {
    const [state, setState] = useState<AccountPageState>({
        page: page,
        keys: [],
        account: {
            email: '',
            name: '',
            type: ''
        },
        events: [],
        linked: [],
        show: false,
        deleteKey: null,
        status: 0,
        loading: true,
        error: false,
        message: null,
    });
    useEffect(() => {
        const fetchAccount = async () => {
            const update: Partial<AccountPageState> = {};
            await userService.getAccountInfo(page).then(
                data => {
                    if (Object.prototype.hasOwnProperty.call(data.data, 'account')) {
                        const dta = data.data as GetAccountResponse
                        const sortedKeys = dta.keys ? dta.keys.sort((a: Key, b: Key) => {
                            if (a.name !== b.name) {
                                return ('' + b.name).localeCompare(a.name)
                            }
                            return ('' + a.value).localeCompare(b.value)
                        }) : [];
                        update.account = dta.account;
                        update.keys = sortedKeys;
                        update.events = dta.events ? dta.events : [];
                        update.linked = dta.linked ? dta.linked : [];
                    } else {
                        const err = data.data as ErrorResponse
                        update.error = true;
                        update.message = err.message;
                    }
                    update.status = data.status;
                    update.loading = false;
                },
                error => {
                    if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                        const err = error as ErrorWithStatus
                        update.message = err.message;
                        update.status = err.status;
                    }
                    update.error = true;
                });
            setState(prev => ({ ...prev, ...update }));
        };
        fetchAccount().catch(() => {});
    }, [page]);
    return { state, setState };
}