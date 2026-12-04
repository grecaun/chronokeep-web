import { useEffect, useState } from "react";
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus, GetAccountResponse, GetAllUserAccountsResponse, GetUserAccountResponse } from "../Interfaces/responses";
import { AccountPageState, AccountsListState, MyAccountState } from "../Interfaces/states";
import { Key, Service } from "../Interfaces/types";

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

// AccountsListLoader gets every account from the accounts API, for admins. reload fetches them again.
export function AccountsListLoader(): { state: AccountsListState, reload: () => void } {
    const [state, setState] = useState<AccountsListState>({
        page: 'accounts',
        accounts: [],
        status: 0,
        loading: true,
        error: false,
        message: null,
    });
    const [count, setCount] = useState(0);
    useEffect(() => {
        const fetchAccounts = async () => {
            const update: Partial<AccountsListState> = { loading: false };
            await userService.getAllAccounts().then(
                data => {
                    update.status = data.status;
                    if (data.data !== null && Object.prototype.hasOwnProperty.call(data.data, 'accounts')) {
                        const accounts = (data.data as GetAllUserAccountsResponse).accounts ?? [];
                        update.accounts = [...accounts].sort((a, b) => a.name.localeCompare(b.name));
                        update.error = false;
                    }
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
        fetchAccounts().catch(() => {});
    }, [count]);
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
        childKey: null,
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