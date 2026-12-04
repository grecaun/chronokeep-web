import { ErrorMessage, Field, Form, Formik } from "formik";
import * as Yup from 'yup';
import Submitting from "./Submitting";
import { userService } from "../Auth/_services/user.service";
import { ErrorResponse, ErrorWithStatus } from "../Interfaces/responses";
import { accessTypes, serviceNames, services } from "./access";

// AddAccount adds an account to the accounts API. Its name, email and password work everywhere, and
// it's given a type on each API it should be able to use. Admins are admins on every API.
function AddAccount(props: { onAdded: () => void }) {
    return (
        <div className="event-list accordion chronokeep-card" id="add-account-accord">
            <div className="accordion-item">
                <h2 className="accordion-header chronokeep-card-header text-center text-important">
                    <button className="accordion-button collapsed chronokeep-card-header" type="button" data-bs-toggle="collapse" data-bs-target="#collapse-add-account" aria-expanded="false" aria-controls="collapse-add-account">
                        Add Account
                    </button>
                </h2>
                <div id="collapse-add-account" className="accordion-collapse collapse" data-bs-parent="#add-account-accord">
                    <Formik
                        enableReinitialize={true}
                        initialValues={{
                            name: "",
                            email: "",
                            password: "",
                            admin: false,
                            results: "registration",
                            remote: "",
                        }}
                        validationSchema={Yup.object().shape({
                            name: Yup.string().required('Name is required'),
                            email: Yup.string().email('Invalid email format').required('Email is required'),
                            password: Yup.string().required('Password is required').min(8, 'Minimum password length is 8.'),
                        })}
                        onSubmit={({ name, email, password, admin, results, remote }, { setStatus, setSubmitting, resetForm }) => {
                            setStatus();
                            const access: { [service: string]: string } = {};
                            if (!admin && results !== "") {
                                access.results = results;
                            }
                            if (!admin && remote !== "") {
                                access.remote = remote;
                            }
                            userService.addAccount(name, email, admin ? "admin" : "user", password, access)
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
                            <Form className="add-account-form accordion-body">
                                <label className="chronokeep-label form-label-sm" htmlFor="add-account-name">Name</label>
                                <Field name="name" type="text" id="add-account-name" className={'chronokeep-input form-control form-control-sm' + (errors.name && touched.name ? ' is-invalid' : '')} />
                                <ErrorMessage name="name" component="div" className="invalid-feedback" />
                                <label className="chronokeep-label form-label-sm" htmlFor="add-account-email">Email</label>
                                <Field name="email" type="text" id="add-account-email" className={'chronokeep-input form-control form-control-sm' + (errors.email && touched.email ? ' is-invalid' : '')} />
                                <ErrorMessage name="email" component="div" className="invalid-feedback" />
                                <label className="chronokeep-label form-label-sm" htmlFor="add-account-password">Password</label>
                                <Field name="password" type="password" id="add-account-password" autoComplete="new-password" className={'chronokeep-input form-control form-control-sm' + (errors.password && touched.password ? ' is-invalid' : '')} />
                                <ErrorMessage name="password" component="div" className="invalid-feedback" />
                                <div className="form-check mt-3">
                                    <Field name="admin" type="checkbox" id="add-account-admin" className="form-check-input" />
                                    <label className="form-check-label" htmlFor="add-account-admin">Admin on every API</label>
                                </div>
                                { !values.admin &&
                                    <div className="row g-2">
                                        { services.map(service => (
                                            <div className="col-sm" key={service}>
                                                <label className="chronokeep-label form-label-sm" htmlFor={`add-account-${service}`}>{serviceNames[service]}</label>
                                                <Field name={service} as="select" id={`add-account-${service}`} className="chronokeep-input form-select form-select-sm">
                                                    <option value="">No access</option>
                                                    { accessTypes[service].map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                                </Field>
                                            </div>
                                        ))}
                                    </div>
                                }
                                <div className="text-center mt-3">
                                    {!isSubmitting &&
                                        <button type="submit" key="submit-add-account" className="btn btn-danger btn-chronokeep" id="add-account-button">
                                            Add
                                        </button>
                                    }
                                    {isSubmitting &&
                                        <Submitting />
                                    }
                                </div>
                                {status &&
                                    <div className={'alert alert-danger chronokeep-alert text-center mt-3'}>{status}</div>
                                }
                            </Form>
                        )}
                    </Formik>
                </div>
            </div>
        </div>
    )
}

export default AddAccount;
