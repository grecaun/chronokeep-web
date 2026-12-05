import { ErrorMessage, Field, Form } from "formik";
import Submitting from "./Submitting";

// FormModal is a modal holding a form, with its buttons at the bottom in the site's grey: Cancel
// filled and the save button outlined. It's only drawn while it's open, so it starts empty each time,
// and Cancel closes it.
function FormModal(props: { id: string, title: string, children: React.ReactNode, saveText: string, isSubmitting: boolean, status: string | undefined, handleClose: () => void }) {
    return (
        <div className="modal fade show display-block ck-form-modal" tabIndex={-1} role="dialog" aria-labelledby={`${props.id}-title`}>
            <div className="modal-dialog modal-dialog-centered" role="document">
                <div className="modal-content">
                    <Form>
                        <div className="modal-header">
                            <h5 className="modal-title" id={`${props.id}-title`}>{props.title}</h5>
                        </div>
                        <div className="modal-body">
                            {props.children}
                            { props.status &&
                                <div className="alert alert-danger chronokeep-alert text-center">{props.status}</div>
                            }
                        </div>
                        <div className="modal-footer">
                            { !props.isSubmitting &&
                                <button type="submit" className="btn btn-ck-outline">{props.saveText}</button>
                            }
                            { props.isSubmitting &&
                                <Submitting />
                            }
                            <button type="button" className="btn btn-ck-solid" onClick={() => { props.handleClose() }}>Cancel</button>
                        </div>
                    </Form>
                </div>
            </div>
        </div>
    )
}

// TextField is a field in a form modal, named above it.
export function TextField(props: { name: string, label: string, type: string, id: string, autoComplete?: string, error: string | undefined, touched: boolean | undefined }) {
    return (
        <div>
            <label className="chronokeep-label form-label-sm" htmlFor={props.id}>{props.label}</label>
            <Field name={props.name} type={props.type} id={props.id} autoComplete={props.autoComplete}
                className={'chronokeep-input form-control form-control-sm' + (props.error && props.touched ? ' is-invalid' : '')} />
            <ErrorMessage name={props.name} component="div" className="invalid-feedback" />
        </div>
    )
}

export default FormModal;
