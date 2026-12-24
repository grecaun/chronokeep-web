import { useState } from "react";
import { Field, Formik } from "formik";
import * as Yup from 'yup';
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus } from "../Interfaces/responses";
import { UserAccount } from "../Interfaces/types";
import { AccountsListLoader } from "../loaders/account";
import { accessType, accessTypes, serviceNames, services } from "../helpers/access";
import ErrorMsg from "./ErrorMsg";
import Loading from "./Loading";
import Modal from "./Modal";
import FormModal, { TextField } from "./FormModal";
import lock from '/img/lock.svg';
import unlock from '/img/unlock.svg';
import trash from '/img/trash3.svg';
import cancel from '/img/x.svg';
import edit from '/img/pencil-square.svg';
import save from '/img/check.svg';
import add from '/img/plus.svg';
import crown from '/img/crown.svg';
import lockFill from '/img/lock-fill.svg';
import link from '/img/link.svg';
import linkBroken from '/img/link-broken.svg';
import key from '/img/key.svg';
import Icon from './Icon';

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

// AccountLinks says how an account is linked: to you, to the names of others, and whether it can be
// linked to you (only registration accounts on results can be).
interface AccountLinks {
    mine: boolean
    others: string[]
    canLink: boolean
}

// LinkMark is the link beside an account's name. Blue is linked to you, and clicking it breaks that
// link. Grey is linked only to others, and broken is linked to no one; clicking either links it to
// you.
function LinkMark(props: { account: UserAccount, links: AccountLinks, busy: boolean, link: () => void, unlink: () => void }) {
    const email = props.account.email;
    const links = props.links;
    if (links.mine) {
        // it can be linked to others as well, who keep it when it's unlinked from you
        const title = links.others.length > 0
            ? `Linked to you and ${links.others.join(', ')}. Click to unlink from you.`
            : 'Linked to you. Click to unlink.';
        return (
            <button type="button" className="ck-mark ck-mark-button ck-mark-linked" disabled={props.busy} title={title} onClick={props.unlink}>
                <Icon src={link} alt={`unlink ${email}`} />
            </button>
        )
    }
    const others = links.others.length > 0 ? `Linked to ${links.others.join(', ')}.` : 'Not linked.';
    if (links.canLink) {
        return (
            <button type="button" className="ck-mark ck-mark-button" disabled={props.busy} title={`${others} Click to link to you.`} onClick={props.link}>
                <Icon src={links.others.length > 0 ? link : linkBroken} alt={`link ${email} to you`} />
            </button>
        )
    }
    if (links.others.length > 0) {
        return (
            <span className="ck-mark" title={others}>
                <Icon src={link} alt={others} />
            </span>
        )
    }
    return null;
}

// AccountRow is one account in the list. Its access to each API is shown as text until the edit button is
// clicked, which turns it into a choice for each API that can be saved. Without manage (for accounts
// that aren't admins) it's an account linked to yours, which can only be unlinked.
function AccountRow(props: { account: UserAccount, links: AccountLinks, manage: boolean, isMe: boolean, isFirst: boolean, run: (email: string, change: Promise<unknown>) => void, busy: boolean, remove: (account: UserAccount) => void, unlink: (account: UserAccount) => void, setPassword: (account: UserAccount) => void }) {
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
                    { isAdmin &&
                        <span className="ck-mark ck-mark-admin" title="Admin"><Icon src={crown} alt="Admin" /></span>
                    }
                    { account.locked &&
                        <span className="ck-mark ck-mark-locked" title="Locked"><Icon src={lockFill} alt="Locked" /></span>
                    }
                    <LinkMark account={account} links={props.links} busy={props.busy}
                        link={() => props.run(account.email, userService.linkAccount(account.email))}
                        unlink={() => props.unlink(account)} />
                </div>
                <div className="ck-cell-sub">{account.email}</div>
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
                    { !editing &&
                        <div className="ck-value">
                            { accessType(account, service) === '' && <span className="ck-muted">No access</span> }
                            { accessType(account, service) !== '' && accessName(account, service) }
                        </div>
                    }
                </div>
            ))}
            <div role="cell" className="ck-actions">
                {/* key and lock come first; while editing, edit becomes save, delete becomes cancel and the key
                    waits. The first account changes its own password, and so does each admin on their profile */}
                { manage && !props.isMe && !props.isFirst &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy || editing} title="Change its password."
                        onClick={() => props.setPassword(account)}>
                        <Icon src={key} alt={`change password for ${account.email}`} />
                    </button>
                }
                { manage && account.locked &&
                    <button type="button" className="btn ck-icon-button ck-icon-button-locked" disabled={props.busy} title="Locked. Unlock it."
                        onClick={() => props.run(account.email, userService.unlockAccount(account.email))}>
                        <Icon src={lock} alt={`unlock ${account.email}`} />
                    </button>
                }
                { manage && !account.locked && !props.isFirst &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy} title="Lock it until an admin unlocks it."
                        onClick={() => props.run(account.email, userService.lockAccount(account.email))}>
                        <Icon src={unlock} alt={`lock ${account.email}`} />
                    </button>
                }
                { editing &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy} title="Save"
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
                        <Icon src={save} alt={`save access for ${account.email}`} />
                    </button>
                }
                { manage && !isAdmin && !editing &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy} title="Change access"
                        onClick={() => {
                            setEditing(true);
                            setAccess({});
                        }}>
                        <Icon src={edit} alt={`edit access for ${account.email}`} />
                    </button>
                }
                { editing &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy} title="Cancel"
                        onClick={() => {
                            setEditing(false);
                            setAccess({});
                        }}>
                        <Icon src={cancel} alt={`cancel editing ${account.email}`} />
                    </button>
                }
                { manage && !props.isMe && !editing &&
                    <button type="button" className="btn ck-icon-button" disabled={props.busy} title="Delete it."
                        onClick={() => props.remove(account)}>
                        <Icon src={trash} alt={`delete ${account.email}`} />
                    </button>
                }
            </div>
        </div>
    )
}

// errorMessage is the message in an error from the APIs, if it has one.
function errorMessage(error: unknown): string | undefined {
    let output: string | undefined = undefined;
    if (error !== null && typeof error === 'object' && Object.prototype.hasOwnProperty.call(error, 'message')) {
        output = (error as ErrorWithStatus).message;
    }
    return output;
}

// AddAccountModal adds an account. A registration account can only register people on results, and
// is linked to the account that made it. Admins pick what the new account can use on each API, and
// picking registration on results makes it one of those; everyone else can only make those.
function AddAccountModal(props: { isAdmin: boolean, handleClose: () => void, onAdded: () => void }) {
    return (
        <Formik
            initialValues={{
                name: "",
                email: "",
                password: "",
                repeatPassword: "",
                results: props.isAdmin ? "free" : "registration",
                remote: "",
            }}
            validationSchema={Yup.object().shape({
                name: Yup.string().required('Name is required'),
                email: Yup.string().email('Invalid email format').required('Email is required'),
                password: Yup.string().required('Password is required').min(8, 'Minimum password length is 8.'),
                repeatPassword: Yup.string().required('You must verify the password.').oneOf([Yup.ref('password'), ''], 'Passwords must match'),
            })}
            onSubmit={({ name, email, password, results, remote }, { setStatus, setSubmitting }) => {
                setStatus();
                let adding;
                if (results === "registration" || !props.isAdmin) {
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
                            props.onAdded();
                            props.handleClose();
                        },
                        error => {
                            setStatus(errorMessage(error));
                            setSubmitting(false);
                        }
                    )
            }}
            >
            {({ errors, status, touched, isSubmitting, values }) => (
                <FormModal id="add-account" title="Add Account" saveText="Add" isSubmitting={isSubmitting} status={status as string | undefined} handleClose={props.handleClose}>
                    <TextField name="name" label="Name" type="text" id="add-account-name" error={errors.name} touched={touched.name} />
                    <TextField name="email" label="Email" type="text" id="add-account-email" error={errors.email} touched={touched.email} />
                    <TextField name="password" label="Password" type="password" id="add-account-password" autoComplete="new-password" error={errors.password} touched={touched.password} />
                    <TextField name="repeatPassword" label="Confirm Password" type="password" id="add-account-repeat-password" autoComplete="new-password" error={errors.repeatPassword} touched={touched.repeatPassword} />
                    { props.isAdmin &&
                        <div className="ck-form-pair">
                            { services.map(service => (
                                <div key={service}>
                                    <label className="chronokeep-label form-label-sm" htmlFor={`add-account-${service}`}>{serviceNames[service]}</label>
                                    { service === 'remote' && values.results === 'registration' &&
                                        <select id="add-account-remote" className="chronokeep-input form-select form-select-sm" disabled value=""
                                            title="Registration accounts can only register people on results.">
                                            <option value="">No access</option>
                                        </select>
                                    }
                                    { (service !== 'remote' || values.results !== 'registration') &&
                                        <Field name={service} as="select" id={`add-account-${service}`} className="chronokeep-input form-select form-select-sm">
                                            <option value="">No access</option>
                                            { accessTypes[service].map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                        </Field>
                                    }
                                </div>
                            ))}
                        </div>
                    }
                    { values.results === 'registration' &&
                        <div className="ck-note">A registration account can only register people on results, and is linked to yours.</div>
                    }
                </FormModal>
            )}
        </Formik>
    )
}

// PasswordModal lets an admin give another account a new password, which logs that account out
// everywhere.
function PasswordModal(props: { account: UserAccount, handleClose: () => void }) {
    const account = props.account;
    return (
        <Formik
            initialValues={{
                password: "",
                repeatPassword: "",
            }}
            validationSchema={Yup.object().shape({
                password: Yup.string().required('Password is required').min(8, 'Minimum password length is 8.'),
                repeatPassword: Yup.string().required('You must verify the new password.').oneOf([Yup.ref('password'), ''], 'Passwords must match'),
            })}
            onSubmit={({ password }, { setStatus, setSubmitting }) => {
                setStatus();
                userService.setPassword(account.email, password)
                    .then(
                        () => {
                            setSubmitting(false);
                            props.handleClose();
                        },
                        error => {
                            setStatus(errorMessage(error));
                            setSubmitting(false);
                        }
                    )
            }}
            >
            {({ errors, status, touched, isSubmitting }) => (
                <FormModal id="set-password" title={account.name} saveText="Save" isSubmitting={isSubmitting} status={status as string | undefined} handleClose={props.handleClose}>
                    <TextField name="password" label="New Password" type="password" id="set-password-password" autoComplete="new-password" error={errors.password} touched={touched.password} />
                    <TextField name="repeatPassword" label="Confirm New Password" type="password" id="set-password-repeat-password" autoComplete="new-password" error={errors.repeatPassword} touched={touched.repeatPassword} />
                    <div className="ck-note">{account.email} will be logged out everywhere.</div>
                </FormModal>
            )}
        </Formik>
    )
}

// ManageAccounts is the list of accounts. Admins see every account, marked when it's linked, and can
// link registration accounts to theirs, change what each can use, lock, unlock and delete them.
// Admins can also give another account a new password. Everyone else sees the accounts linked to
// theirs and can unlink them. Accounts are added with the button at the top.
function ManageAccounts(props: { me: UserAccount, isAdmin: boolean }) {
    const isAdmin = props.isAdmin;
    const { state, reload } = AccountsListLoader(isAdmin);
    const [message, setMessage] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<UserAccount | null>(null);
    const [unlinking, setUnlinking] = useState<UserAccount | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [settingPassword, setSettingPassword] = useState<UserAccount | null>(null);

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
    // linksOf says how an account is linked, naming the others it's linked to when they're in the list.
    const linksOf = (account: UserAccount): AccountLinks => {
        const mains = state.links[account.email] ?? [];
        const mine = mains.includes(props.me.email);
        return {
            mine: mine,
            others: mains.filter(main => main !== props.me.email).map(main => names[main] ?? main),
            canLink: isAdmin && !mine && accessType(account, 'results') === 'registration',
        };
    };
    // your own account comes first, then the ones linked to you, then everyone else, each by name with
    // the numbers in names in order, so Registration 2 comes before Registration 11
    const rankOf = (account: UserAccount): number => {
        let output = 2;
        if (account.email === props.me.email) {
            output = 0;
        } else if (linksOf(account).mine === true) {
            output = 1;
        }
        return output;
    };
    const sorted = [...state.accounts].sort((one, two) => {
        let output = rankOf(one) - rankOf(two);
        if (0 === output) {
            output = one.name.localeCompare(two.name, undefined, { numeric: true, sensitivity: 'base' });
        }
        if (0 === output) {
            output = one.email.localeCompare(two.email);
        }
        return output;
    });
    // Admins can link an account again with a click, but an account unlinked from anyone else's list
    // leaves it, so they're asked first.
    const unlink = (account: UserAccount) => {
        if (isAdmin) {
            run(account.email, userService.removeLinkedAccount(account.email));
        } else {
            setUnlinking(account);
        }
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
            <Modal id="unlink-account-modal" show={unlinking !== null} handleClose={() => setUnlinking(null)} save={() => {
                    const account = unlinking!;
                    setUnlinking(null);
                    run(account.email, userService.removeLinkedAccount(account.email));
                }} title="Unlink" text={unlinking ? `Unlink ${unlinking.name} (${unlinking.email})? It won't be listed here any more.` : ''} saveText="Unlink" />
            { adding &&
                <AddAccountModal isAdmin={isAdmin} handleClose={() => setAdding(false)} onAdded={reload} />
            }
            { settingPassword !== null &&
                <PasswordModal account={settingPassword} handleClose={() => setSettingPassword(null)} />
            }
            <div className="card-header chronokeep-card-header ck-card-header">
                <h3 className="ck-card-title text-center text-important">Accounts</h3>
                <button type="button" className="btn ck-icon-button ck-card-header-button" title="Add an account." onClick={() => setAdding(true)}>
                    <Icon src={add} alt="add account" />
                </button>
            </div>
            { message &&
                <div className="alert alert-danger chronokeep-alert text-center m-2">{message}</div>
            }
            { state.linksFailed &&
                <div className="ck-note">Results couldn't say which accounts are linked, so links aren't shown.</div>
            }
            <div role="table" aria-label="Accounts" className="ck-table accounts-table">
                <div role="row" className="ck-table-head">
                    <div role="columnheader">Account</div>
                    { services.map(service => <div role="columnheader" className="ck-head-value" key={service}>{serviceNames[service]}</div>) }
                    <div role="columnheader"></div>
                </div>
                { sorted.map(account => (
                    <AccountRow account={account} key={account.email} links={linksOf(account)} manage={isAdmin}
                        isMe={account.email === props.me.email} isFirst={firstID === account.id}
                        run={run} busy={busy === account.email} remove={setDeleting} unlink={unlink} setPassword={setSettingPassword} />
                ))}
            </div>
        </div>
    )
}

export default ManageAccounts;
