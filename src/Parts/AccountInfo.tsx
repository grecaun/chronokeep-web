import { useState } from 'react';
import { Formik, Field, Form, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import { userService } from '../Auth/_services/user.service';
import Submitting from './Submitting';
import Modal from './Modal';
import Icon from './Icon';
import FormModal, { TextField } from './FormModal';
import edit from '/img/pencil-square.svg';
import { AccountInfoProps } from '../Interfaces/props';
import { ErrorResponse, ErrorWithStatus, GetAccountResponse } from '../Interfaces/responses';

// errorMessage is what an error from the accounts API says, if it says anything.
function errorMessage(error: unknown): string | undefined {
    let output: string | undefined = undefined;
    if (error !== null && typeof error === 'object' && Object.prototype.hasOwnProperty.call(error, 'message')) {
        output = (error as ErrorWithStatus).message;
    }
    return output;
}

// ChangePasswordModal changes the password of the account that's logged in, which logs it out everywhere
// else. onChanged is called once it's changed.
function ChangePasswordModal(props: { email: string, handleClose: () => void, onChanged: () => void }) {
    return (
        <Formik
            initialValues={{
                oldPassword: '',
                password: '',
                repeatPassword: ''
            }}
            validationSchema={Yup.object().shape({
                oldPassword: Yup.string().required("You must verify your current password"),
                password: Yup.string().required("Password is required").min(8, 'Minimum password length is 8.'),
                repeatPassword: Yup.string().required("You must verify the new password.").oneOf([Yup.ref('password'), ''], 'Passwords must match')
            })}
            onSubmit={({ oldPassword, password }, { setStatus, setSubmitting }) => {
                setStatus();
                userService.changePassword(oldPassword, password, props.email)
                    .then(
                        () => {
                            setSubmitting(false);
                            props.onChanged();
                            props.handleClose();
                        },
                        error => {
                            setSubmitting(false);
                            setStatus(errorMessage(error));
                        }
                    )
            }}
        >
            {({ errors, status, touched, isSubmitting }) => (
                <FormModal id="change-password" title="Change Password" saveText="Save" isSubmitting={isSubmitting} status={status as string | undefined} handleClose={props.handleClose}>
                    <TextField name="oldPassword" label="Old Password" type="password" id="oldPassword" autoComplete="current-password" error={errors.oldPassword} touched={touched.oldPassword} />
                    <TextField name="password" label="New Password" type="password" id="password" autoComplete="new-password" error={errors.password} touched={touched.password} />
                    <TextField name="repeatPassword" label="Repeat New Password" type="password" id="repeatPassword" autoComplete="new-password" error={errors.repeatPassword} touched={touched.repeatPassword} />
                    <div className="ck-note">You'll be logged out everywhere else, and will have to log in again there with the new password.</div>
                </FormModal>
            )}
        </Formik>
    )
}

// ProfileField is the name or email on the profile, shown as text until the profile is edited.
function ProfileField(props: { name: string, label: string, id: string, value: string, editing: boolean, error: string | undefined, touched: boolean | undefined }) {
    return (
        <div className="ck-profile-field">
            { props.editing &&
                <label className="chronokeep-label form-label-sm" htmlFor={props.id}>{props.label}</label>
            }
            { !props.editing &&
                <div className="chronokeep-label form-label-sm">{props.label}</div>
            }
            { props.editing &&
                <Field name={props.name} type="text" id={props.id} className={'chronokeep-input form-control form-control-sm' + (props.error && props.touched ? ' is-invalid' : '')} />
            }
            { !props.editing &&
                <div className="ck-value">{props.value}</div>
            }
            <ErrorMessage name={props.name} component="div" className="invalid-feedback" />
        </div>
    )
}

// EmailChange is a change waiting on the email change to be confirmed, with what's needed to show how
// it went.
interface EmailChange {
    name: string
    email: string
    setStatus: (status?: string) => void
    setSubmitting: (isSubmitting: boolean) => void
}

// AccountInfo is the profile: the account's name and email, edited together from the edit button at the
// top, and a button to change its password. Only admins can change their email.
function AccountInfo(props: AccountInfoProps) {
    const [account, setAccount] = useState(props.account);
    const [editing, setEditing] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [passwordChanged, setPasswordChanged] = useState(false);
    const [emailChange, setEmailChange] = useState<EmailChange | null>(null);

    // saveName saves the name if it changed
    const saveName = (name: string): Promise<void> => {
        if (name === account.name) {
            return Promise.resolve();
        }
        return userService.updateAccountInfo(name, account.email, account.type)
            .then(data => {
                if (!Object.prototype.hasOwnProperty.call(data.data, 'account')) {
                    throw new Error((data.data as ErrorResponse).message);
                }
                setAccount({ ...account, name: (data.data as GetAccountResponse).account.name });
            });
    };

    // changeEmail saves the name and then the email, which logs the account out
    const changeEmail = (change: EmailChange) => {
        setEmailChange(null);
        saveName(change.name)
            .then(() => userService.changeEmail(account.email, change.email))
            .then(
                () => {
                    window.location.reload();
                },
                error => {
                    change.setSubmitting(false);
                    change.setStatus(errorMessage(error));
                }
            );
    };

    return (
        <div className="account-info card chronokeep-card">
            <Modal id="email-modal" show={emailChange !== null} handleClose={() => {
                    emailChange?.setSubmitting(false);
                    setEmailChange(null);
                }} save={() => { changeEmail(emailChange!); }} title="Warning" text="Changing your email will log you out. Please confirm this action." saveText="Confirm" />
            { changingPassword &&
                <ChangePasswordModal email={account.email} handleClose={() => setChangingPassword(false)} onChanged={() => setPasswordChanged(true)} />
            }
            <div className="card-header chronokeep-card-header ck-card-header">
                <h3 className="ck-card-title text-center text-important">Profile</h3>
                { !editing &&
                    <button type="button" className="btn ck-icon-button ck-card-header-button" title="Edit your profile." onClick={() => setEditing(true)}>
                        <Icon src={edit} alt="edit profile" />
                    </button>
                }
            </div>
            <div className="card-body">
                <Formik
                    enableReinitialize={true}
                    initialValues={{
                        name: account.name,
                        email: account.email
                    }}
                    validationSchema={Yup.object().shape({
                        name: Yup.string().required('Name is required'),
                        email: Yup.string().email('Invalid email format').required('Email is required')
                    })}
                    onSubmit={({ name, email }, { setStatus, setSubmitting }) => {
                        setStatus();
                        if (email !== account.email) {
                            // changing the email logs you out, so ask first
                            setEmailChange({ name: name, email: email, setStatus: setStatus, setSubmitting: setSubmitting });
                            return;
                        }
                        saveName(name)
                            .then(
                                () => {
                                    setSubmitting(false);
                                    setEditing(false);
                                },
                                error => {
                                    setSubmitting(false);
                                    setStatus(errorMessage(error));
                                }
                            );
                    }}
                >
                    {({ errors, status, touched, isSubmitting, resetForm }) => (
                        <Form className="ck-profile">
                            <ProfileField name="name" label="Name" id="account-name" value={account.name} editing={editing} error={errors.name} touched={touched.name} />
                            {/* only admins can change an email, so it stays text for everyone else */}
                            <ProfileField name="email" label="Email" id="account-email" value={account.email} editing={editing && account.type === 'admin'} error={errors.email} touched={touched.email} />
                            { status &&
                                <div className="alert alert-danger chronokeep-alert text-center">{status}</div>
                            }
                            { passwordChanged && !editing &&
                                <div className="ck-note text-center" role="status">Password changed.</div>
                            }
                            <div className="ck-profile-buttons">
                                { editing && !isSubmitting &&
                                    <button type="submit" className="btn btn-ck-solid">Save</button>
                                }
                                { editing && isSubmitting &&
                                    <Submitting />
                                }
                                { editing &&
                                    <button type="button" className="btn btn-ck-outline" disabled={isSubmitting} onClick={() => {
                                        resetForm();
                                        setEditing(false);
                                    }}>Cancel</button>
                                }
                                { !editing &&
                                    <button type="button" className="btn btn-ck-outline" onClick={() => setChangingPassword(true)}>Change Password</button>
                                }
                            </div>
                        </Form>
                    )}
                </Formik>
            </div>
        </div>
    )
}

export default AccountInfo;
