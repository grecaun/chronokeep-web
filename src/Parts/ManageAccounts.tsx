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
import cancel from '/img/x.svg';
import gear from '/img/gear.svg';
import save from '/img/sd-card.svg';
import add from '/img/plus.svg';
import crown from '/img/crown.svg';
import lockFill from '/img/lock-fill.svg';
import link from '/img/link.svg';
import linkBroken from '/img/link-broken.svg';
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
        return (
            <button type="button" className="ck-mark ck-mark-button ck-mark-linked" disabled={props.busy} title="Linked to you. Click to unlink." onClick={props.unlink}>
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

// AccountRow is one account in the list. Its access to each API is shown as text until the gear is
// clicked, which turns it into a choice for each API that can be saved. Without manage (for accounts
// that aren't admins) it's an account linked to yours, which can only be unlinked.
function AccountRow(props: { account: UserAccount, links: AccountLinks, manage: boolean, isMe: boolean, isFirst: boolean, run: (email: string, change: Promise<unknown>) => void, busy: boolean, remove: (account: UserAccount) => void, unlink: (account: UserAccount) => void }) {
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
                {/* lock comes first; while editing, edit becomes save and delete becomes cancel */}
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
                        <Icon src={gear} alt={`edit access for ${account.email}`} />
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
                        <label className="ck-field-label" htmlFor="add-account-name">Name</label>
                        <Field name="name" type="text" id="add-account-name" className={'chronokeep-input form-control form-control-sm' + (errors.name && touched.name ? ' is-invalid' : '')} />
                        <ErrorMessage name="name" component="div" className="invalid-feedback" />
                    </div>
                    <div role="cell" className="ck-cell">
                        <label className="ck-field-label" htmlFor="add-account-email">Email</label>
                        <Field name="email" type="text" id="add-account-email" className={'chronokeep-input form-control form-control-sm' + (errors.email && touched.email ? ' is-invalid' : '')} />
                        <ErrorMessage name="email" component="div" className="invalid-feedback" />
                    </div>
                    <div role="cell" className="ck-cell">
                        <label className="ck-field-label" htmlFor="add-account-password">Password</label>
                        <Field name="password" type="password" id="add-account-password" autoComplete="new-password" className={'chronokeep-input form-control form-control-sm' + (errors.password && touched.password ? ' is-invalid' : '')} />
                        <ErrorMessage name="password" component="div" className="invalid-feedback" />
                    </div>
                    { services.map(service => (
                        <div role="cell" className="ck-cell" key={service}>
                            <label className="ck-field-label" htmlFor={`add-account-${service}`}>{serviceNames[service]}</label>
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
                    <div role="cell" className="ck-cell add-account-linked">
                        <div className="form-check form-switch">
                            <Field name="linked" type="checkbox" role="switch" id="add-account-linked" className="form-check-input" disabled={!props.isAdmin} />
                            <label className="form-check-label" htmlFor="add-account-linked">Linked account</label>
                        </div>
                    </div>
                    <div role="cell" className="ck-actions">
                        { !isSubmitting &&
                            <button type="submit" className="btn ck-icon-button" id="add-account-button" title="Add account">
                                <Icon src={add} alt="add account" />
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

// ManageAccounts is the list of accounts. Admins see every account, marked when it's linked, and can
// link registration accounts to theirs, change what each can use, lock, unlock and delete them.
// Everyone else sees the accounts linked to theirs and can unlink them. Accounts are added from the
// last row.
function ManageAccounts(props: { me: UserAccount, isAdmin: boolean }) {
    const isAdmin = props.isAdmin;
    const { state, reload } = AccountsListLoader(isAdmin);
    const [message, setMessage] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<UserAccount | null>(null);
    const [unlinking, setUnlinking] = useState<UserAccount | null>(null);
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
            <h3 className="card-header chronokeep-card-header text-center text-important">Accounts</h3>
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
                { state.accounts.map(account => (
                    <AccountRow account={account} key={account.email} links={linksOf(account)} manage={isAdmin}
                        isMe={account.email === props.me.email} isFirst={firstID === account.id}
                        run={run} busy={busy === account.email} remove={setDeleting} unlink={unlink} />
                ))}
                <AddAccountRow isAdmin={isAdmin} onAdded={reload} />
            </div>
        </div>
    )
}

export default ManageAccounts;
