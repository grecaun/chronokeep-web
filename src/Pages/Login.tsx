import { useState } from 'react';
import { Formik, Field, Form, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import { authenticationService } from '../Auth/_services/authentication.service';
import { LoginState } from '../Interfaces/states';
import { ErrorWithStatus } from '../Interfaces/responses';
import { Navigate, useLocation } from 'react-router-dom';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

// Login logs in to the accounts API. The one login works for results and remote.
function Login() {
    const location = useLocation();
    useDocumentTitle(`Chronokeep - Login`);
    const [state, setState] = useState<LoginState>({
        page: 'login',
        success: false,
    });
    if (state.success || authenticationService.currentUserValue) {
        // go back to the page that sent us here, or to the account page
        const from = (location.state as { from?: string } | null)?.from;
        return <Navigate to={from && from.startsWith('/') ? from : '/account'} />
    }
    return (
        <div className="mx-auto sm-max-width text-center container-md border border-light p-5 pt-4">
            <div className="text-center text-important display-5 m-0 mb-3 mt-2">Login</div>
            <Formik
                enableReinitialize={true}
                initialValues={{
                    username: '',
                    password: ''
                }}
                validationSchema={Yup.object().shape({
                    username: Yup.string().required('Email is required'),
                    password: Yup.string().required('Password is required')
                })}
                onSubmit={({ username, password }, { setStatus, setSubmitting }) => {
                    setStatus();
                    authenticationService.login(username, password)
                        .then(
                            () => {
                                setState({
                                    ...state,
                                    success: true,
                                })
                            },
                            error => {
                                setSubmitting(false);
                                if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                                    const err = error as ErrorWithStatus
                                    setStatus(err.message);
                                }
                            }
                        );
                }}
                >
                    {({ errors, status, touched, isSubmitting }) => (
                    <Form>
                        <div className="form-group">
                            <label className="chronokeep-form-label" htmlFor="username">Email</label>
                            <Field id="username" name="username" type="text" autoComplete="username" className={'chronokeep-input form-control' + (errors.username && touched.username ? ' is-invalid' : '')} />
                            <ErrorMessage name="username" component="div" className="invalid-feedback" />
                        </div>
                        <div className="form-group">
                            <label className="chronokeep-form-label" htmlFor="password">Password</label>
                            <Field id="password" name="password" type="password" autoComplete="current-password" className={'chronokeep-input form-control' + (errors.password && touched.password ? ' is-invalid' : '')} />
                            <ErrorMessage name="password" component="div" className="invalid-feedback" />
                        </div>
                        <div className="form-group">
                            {!isSubmitting &&
                            <button type="submit" className="btn btn-primary btn-chronokeep btn-margin-top" disabled={isSubmitting}>Login</button>
                            }
                            {isSubmitting &&
                                <div className="d-flex justify-content-center align-items-center login-spinner-container">
                                    <div className="spinner-border text-chronokeep" role="status">
                                        <span className="visually-hidden">Loading...</span>
                                    </div>
                                </div>
                            }
                        </div>
                        {status &&
                            <div className={'alert alert-danger chronokeep-alert'}>{status}</div>
                        }
                    </Form>
                )}
                </Formik>
        </div>
    )
}

export default Login;