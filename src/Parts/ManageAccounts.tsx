import { useState } from "react";
import { ErrorMessage, Field, Form, Formik } from "formik";
import * as Yup from 'yup';
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus } from "../Interfaces/responses";
import { UserAccount } from "../Interfaces/types";
import { AccountsListLoader } from "../loaders/account";
import { accessType, accessTypes, serviceNames, services } from "./access";
import ErrorMsg from "./ErrorMsg";
import Loading from "./Loading";
import Modal from "./Modal";
import Submitting from "./Submitting";
import lock from '/img/lock.svg';
import unlock from '/img/unlock.svg';
import trash from '/img/trash.svg';
import gear from '/img/gear.svg';
import save from '/img/sd-card.svg';
import add from '/img/add.svg';

function accessName(account: UserAccount, service: 'results' | 'remote'): string {
    let output = "No access";
    const type = accessType(account, service);
    for (const t of accessTypes[service]) {
        if (t.value === type) {
            output = t.text;
        }
    }
    return output;
}

// AccountRow is one account in the list. Its access to each API is shown as text until the gear is
// clicked, which turns it into a choice for each API that can be saved. Without manage (for accounts
// that aren't admins) it's a linked account, which can only be unlinked.
function AccountRow(props: { account: UserAccount, linkedTo: string | null, manage: boolean, isMe: boolean, isFirst: boolean, run: (email: string, change: Promise<unknown>) => void, busy: boolean, remove: (account: UserAccount) => void }) {
    const account = props.account;
    const isAdmin = account.type === 'admin';
    const manage = props.manage;
    const [editing, setEditing] = useState(false);
    const [access, setAccess] = useState<{ [service: string]: string }>({});
    return (
        <div role="row" className="ck-table-row">
            <div role="cell" className="ck-cell">
                <div className="ck-cell-main">
                    {account.name}
                    { isAdmin && <span className="badge account-badge ms-2">Admin</span> }
                    { props.linkedTo !== null && <span className="badge account-badge-linked ms-2">Linked</span> }
                    { account.locked && <span className="badge account-badge-locked ms-2">Locked</span> }
                </div>
                <div className="ck-cell-sub">{account.email}</div>
                { props.linkedTo !== null && manage &&
                    <div className="ck-cell-sub">Linked to {props.linkedTo}</div>
                }
            </div>
            { services.map(service => (
                <div role="cell" className="ck-cell" data-label={serviceNames[service]} key={service}>
                    { editing &&
                        <>
                            <label className="visually-hidden" htmlFor={`access-${service}-${account.email}`}>{serviceNames[service]}</label>
                            <select id={`access-${service}-${account.email}`} className="chronokeep-input form-select form-select-sm"
                                value={access[service] ?? accessType(account, service)}
                                onChange={(e) => setAccess({ ...access, [service]: e.target.value })}>
                                <option value="">No access</option>
                                { accessTypes[service].map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                            </select>
                        </>
                    }
                    { !editing && accessType(account, service) === '' && <span className="ck-muted">No access</span> }
                    { !editing && accessType(account, service) !== '' && accessName(account, service) }
                </div>
            ))}
            <div role="cell" className="ck-actions">
                { editing &&
                    <button type="button" className="btn btn-danger btn-chronokeep" disabled={props.busy} title="Save"
                        onClick={() => {
                            // only the APIs that were changed are sent, one after the other
                            let change: Promise<unknown> = Promise.resolve();
                            for (const service of services) {
                                const type = access[service];
                                if (type !== undefined && type !== accessType(account, service)) {
                                    change = change.then(() => userService.setAccess(account.email, service, type));
                                }
                            }
                            setEditing(false);
                            setAccess({});
                            props.run(account.email, change);
                        }}>
                        <img src={save} alt={`save access for ${account.email}`} />
                    </button>
                }
                { manage && !isAdmin &&
                    <button type="button" className="btn btn-danger btn-chronokeep" disabled={props.busy} title={editing ? "Stop editing" : "Change access"}
                        onClick={() => {
                            setEditing(!editing);
                            setAccess({});
                        }}>
                        <img src={gear} alt={`edit access for ${account.email}`} />
                    </button>
                }
                { manage && account.locked &&
                    <button type="button" className="btn btn-danger btn-chronokeep account-locked-button" disabled={props.busy} title="Locked. Unlock it."
                        onClick={() => props.run(account.email, userService.unlockAccount(account.email))}>
                        <img src={lock} alt={`unlock ${account.email}`} />
                    </button>
                }
                { manage && !account.locked && !props.isFirst &&
                    <button type="button" className="btn btn-danger btn-chronokeep" disabled={props.busy} title="Lock it until an admin unlocks it."
                        onClick={() => props.run(account.email, userService.lockAccount(account.email))}>
                        <img src={unlock} alt={`lock ${account.email}`} />
                    </button>
                }
                { manage && !props.isMe &&
                    <button type="button" className="btn btn-danger btn-chronokeep" disabled={props.busy} title="Delete it."
                        onClick={() => props.remove(account)}>
                        <img src={trash} alt={`delete ${account.email}`} />
                    </button>
                }
                { !manage &&
                    <button type="button" className="btn btn-danger btn-chronokeep" disabled={props.busy} title="Unlink it."
                        onClick={() => props.run(account.email, userService.removeLinkedAccount(account.email))}>
                        <img src={trash} alt={`unlink ${account.email}`} />
                    </button>
                }
            </div>
        </div>
    )
}

// AddAccountRow is the last row of the list, where an account is added. A linked account can only
// register people on results, and is linked to yours. Admins can switch that off and pick what the
// account can use on each API; for everyone else it's always a linked account.
function AddAccountRow(props: { isAdmin: boolean, onAdded: () => void }) {
    return (
        <Formik
            initialValues={{
                name: "",
                email: "",
                password: "",
                linked: !props.isAdmin,
                results: "registration",
                remote: "",
            }}
            validationSchema={Yup.object().shape({
                name: Yup.string().required('Name is required'),
                email: Yup.string().email('Invalid email format').required('Email is required'),
                password: Yup.string().required('Password is required').min(8, 'Minimum password length is 8.'),
            })}
            onSubmit={({ name, email, password, linked, results, remote }, { setStatus, setSubmitting, resetForm }) => {
                setStatus();
                let adding;
                if (linked || !props.isAdmin) {
                    adding = userService.addLinkedAccount(name, email, password);
                } else {
                    const access: { [service: string]: string } = {};
                    if (results !== "") {
                        access.results = results;
                    }
                    if (remote !== "") {
                        access.remote = remote;
                    }
                    adding = userService.addAccount(name, email, "user", password, access);
                }
                adding
                    .then(
                        data => {
                            setSubmitting(false);
                            if (data.data === null || !Object.prototype.hasOwnProperty.call(data.data, 'account')) {
                                const errResponse = data.data as ErrorResponse | null
                                setStatus(errResponse?.message ?? 'Unable To Add Account')
                                return;
                            }
                            resetForm();
                            props.onAdded();
                        },
                        error => {
                            if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                                const e = error as ErrorWithStatus
                                setStatus(e.message);
                            }
                            setSubmitting(false);
                        }
                    )
            }}
            >
            {({ errors, status, touched, isSubmitting, values }) => (
                <Form role="row" className="ck-table-row ck-table-add add-account-form">
                    <div role="cell" className="ck-cell">
                        <label className="visually-hidden" htmlFor="add-account-name">Name</label>
                        <Field name="name" type="text" id="add-account-name" placeholder="Name" className={'chronokeep-input form-control form-control-sm' + (errors.name && touched.name ? ' is-invalid' : '')} />
                        <ErrorMessage name="name" component="div" className="invalid-feedback" />
                        <label className="visually-hidden" htmlFor="add-account-email">Email</label>
                        <Field name="email" type="text" id="add-account-email" placeholder="Email" className={'chronokeep-input form-control form-control-sm' + (errors.email && touched.email ? ' is-invalid' : '')} />
                        <ErrorMessage name="email" component="div" className="invalid-feedback" />
                        <label className="visually-hidden" htmlFor="add-account-password">Password</label>
                        <Field name="password" type="password" id="add-account-password" placeholder="Password" autoComplete="new-password" className={'chronokeep-input form-control form-control-sm' + (errors.password && touched.password ? ' is-invalid' : '')} />
                        <ErrorMessage name="password" component="div" className="invalid-feedback" />
                        <div className="form-check form-switch mt-2">
                            <Field name="linked" type="checkbox" role="switch" id="add-account-linked" className="form-check-input" disabled={!props.isAdmin} />
                            <label className="form-check-label" htmlFor="add-account-linked">Linked account</label>
                        </div>
                    </div>
                    { services.map(service => (
                        <div role="cell" className="ck-cell" data-label={serviceNames[service]} key={service}>
                            <label className="visually-hidden" htmlFor={`add-account-${service}`}>{serviceNames[service]}</label>
                            { values.linked &&
                                <select id={`add-account-${service}`} className="chronokeep-input form-select form-select-sm" disabled
                                    title="Linked accounts can only register people on results." value={service === 'results' ? 'registration' : ''}>
                                    <option value="">No access</option>
                                    <option value="registration">Registration</option>
                                </select>
                            }
                            { !values.linked &&
                                <Field name={service} as="select" id={`add-account-${service}`} className="chronokeep-input form-select form-select-sm">
                                    <option value="">No access</option>
                                    { accessTypes[service].map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                </Field>
                            }
                        </div>
                    ))}
                    <div role="cell" className="ck-actions">
                        { !isSubmitting &&
                            <button type="submit" className="btn btn-danger btn-chronokeep" id="add-account-button" title="Add account">
                                <img src={add} alt="add account" />
                            </button>
                        }
                        { isSubmitting &&
                            <Submitting />
                        }
                    </div>
                    { status &&
                        <div role="cell" className="ck-row-message alert alert-danger chronokeep-alert">{status}</div>
                    }
                </Form>
            )}
        </Formik>
    )
}

// ManageAccounts is the list of accounts. Admins see every account, with linked accounts marked and
// who they're linked to, and can change what each can use, lock, unlock and delete them. Everyone
// else sees the accounts linked to theirs and can unlink them. Accounts are added from the last row.
function ManageAccounts(props: { me: UserAccount, isAdmin: boolean }) {
    const isAdmin = props.isAdmin;
    const { state, reload } = AccountsListLoader(isAdmin);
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

    // The first account made can't be locked, so there's always an admin who can unlock the others.
    let firstID = -1;
    const names: { [email: string]: string } = {};
    for (const account of state.accounts) {
        if (-1 === firstID || account.id < firstID) {
            firstID = account.id;
        }
        names[account.email] = account.name;
    }
    names[props.me.email] = 'you';
    // linkedTo says who an account is linked to, by name when it's in the list.
    const linkedTo = (email: string) => {
        const main = state.links[email];
        if (main === undefined) {
            return null;
        }
        return names[main] ?? main;
    };

    if (state.error === true && state.accounts.length === 0) {
        return <ErrorMsg status={state.status} message={state.message} />
    }
    if (state.loading === true) {
        return <Loading />
    }
    return (
        <div className="card chronokeep-card ck-table-card">
            <Modal id="delete-account-modal" show={deleting !== null} handleClose={() => setDeleting(null)} save={() => {
                    const account = deleting!;
                    setDeleting(null);
                    run(account.email, userService.deleteAccount(account.email));
                }} title="Warning" text={deleting ? `Delete ${deleting.name} (${deleting.email})? They won't be able to log in to anything.` : ''} saveText="Delete" />
            <h3 className="card-header chronokeep-card-header text-center text-important">Accounts</h3>
            { message &&
                <div className="alert alert-danger chronokeep-alert text-center m-2">{message}</div>
            }
            <div role="table" aria-label="Accounts" className="ck-table accounts-table">
                <div role="row" className="ck-table-head">
                    <div role="columnheader">Account</div>
                    { services.map(service => <div role="columnheader" key={service}>{serviceNames[service]}</div>) }
                    <div role="columnheader"></div>
                </div>
                { state.accounts.map(account => (
                    <AccountRow account={account} key={account.email} linkedTo={linkedTo(account.email)} manage={isAdmin}
                        isMe={account.email === props.me.email} isFirst={firstID === account.id}
                        run={run} busy={busy === account.email} remove={setDeleting} />
                ))}
                <AddAccountRow isAdmin={isAdmin} onAdded={reload} />
            </div>
        </div>
    )
}

export default ManageAccounts;
