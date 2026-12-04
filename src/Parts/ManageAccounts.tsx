import { useState } from "react";
import { userService } from "../Auth/_services/user.service";
import { ErrorWithStatus } from "../Interfaces/responses";
import { UserAccount } from "../Interfaces/types";
import { AccountsListLoader } from "../loaders/account";
import { accessType, accessTypes, serviceNames, services } from "./access";
import AddAccount from "./AddAccount";
import ErrorMsg from "./ErrorMsg";
import Loading from "./Loading";
import Modal from "./Modal";

// ManageAccounts is the admin's list of every account: what each can use, unlocking locked ones,
// deleting them, and adding new ones.
function ManageAccounts(props: { me: UserAccount }) {
    const { state, reload } = AccountsListLoader();
    const [message, setMessage] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<UserAccount | null>(null);
    const [busy, setBusy] = useState<string | null>(null);

    // run sends a change, then shows the list again as the accounts API has it.
    const run = (email: string, change: Promise<unknown>) => {
        setMessage(null);
        setBusy(email);
        change.then(
            () => {},
            error => {
                if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                    setMessage((error as ErrorWithStatus).message);
                }
            }
        ).finally(() => {
            setBusy(null);
            reload();
        });
    };

    if (state.error === true && state.accounts.length === 0) {
        return <ErrorMsg status={state.status} message={state.message} />
    }
    if (state.loading === true) {
        return <Loading />
    }
    return (
        <div className="account-container">
            <AddAccount onAdded={reload} />
            <Modal id="delete-account-modal" show={deleting !== null} handleClose={() => setDeleting(null)} save={() => {
                    const account = deleting!;
                    setDeleting(null);
                    run(account.email, userService.deleteAccount(account.email));
                }} title="Warning" text={deleting ? `Delete ${deleting.name} (${deleting.email})? They won't be able to log in to anything.` : ''} saveText="Delete" />
            <div className="card chronokeep-card">
                <h3 className="card-header chronokeep-card-header text-center text-important">Accounts</h3>
                { message &&
                    <div className="alert alert-danger chronokeep-alert text-center m-2">{message}</div>
                }
                <ul className="list-group list-group-flush">
                    { state.accounts.map(account => {
                        const isMe = account.email === props.me.email;
                        const isAdmin = account.type === 'admin';
                        return (
                            <li className="list-group-item account-row" key={account.email}>
                                <div className="account-row-who">
                                    <div className="account-row-name">
                                        {account.name}
                                        { isAdmin && <span className="badge account-badge ms-2">Admin</span> }
                                        { account.locked && <span className="badge account-badge-locked ms-2">Locked</span> }
                                    </div>
                                    <div className="account-row-email">{account.email}</div>
                                </div>
                                <div className="account-row-access">
                                    { services.map(service => (
                                        <div key={service}>
                                            <label className="chronokeep-label form-label-sm" htmlFor={`access-${service}-${account.email}`}>{serviceNames[service]}</label>
                                            <select id={`access-${service}-${account.email}`} className="chronokeep-input form-select form-select-sm"
                                                value={accessType(account, service)}
                                                disabled={isAdmin || busy === account.email}
                                                title={isAdmin ? 'Admins can use every API' : undefined}
                                                onChange={(e) => run(account.email, userService.setAccess(account.email, service, e.target.value))}>
                                                <option value="">No access</option>
                                                { accessTypes[service].map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                            </select>
                                        </div>
                                    ))}
                                </div>
                                <div className="account-row-actions">
                                    { account.locked &&
                                        <button type="button" className="btn btn-sm btn-danger btn-chronokeep" disabled={busy === account.email}
                                            onClick={() => run(account.email, userService.unlockAccount(account.email))}>Unlock</button>
                                    }
                                    { !isMe &&
                                        <button type="button" className="btn btn-sm btn-danger btn-chronokeep" disabled={busy === account.email}
                                            onClick={() => setDeleting(account)}>Delete</button>
                                    }
                                </div>
                            </li>
                        )
                    })}
                </ul>
            </div>
        </div>
    )
}

export default ManageAccounts;
