import { useState } from "react";
import { AddCheckinProps } from "../Interfaces/props";
import { Field, Form, Formik } from "formik";
import { Participant } from "../Interfaces/types";
import { userService } from "../Auth/_services/user.service";
import { AddCheckinParticipantResponse, ErrorResponse, ErrorWithStatus } from "../Interfaces/responses";
import save from '/img/sd-card.svg';
import undo from '/img/undo.svg';
import add from '/img/add.svg';
import Submitting from "./Submitting";
import { bibOwner, bibTakenMessage } from "./BibOwner";

function AddCheckin(props: AddCheckinProps) {
    const [state, setState] = useState({ expanded: false })
    
    const handleClick = () => {
        setState({
            expanded: !state.expanded
        })
    }

    const distances = Array.from(props.distances)
    const slug = props.event.slug
    const year = props.year.year
    if (state.expanded) {
        return (
            <div className="part-forms part-shared" key={`-add`}>
                <Formik
                    enableReinitialize={false}
                    initialValues={{
                        bib: "",
                        first: "",
                        last: "",
                        birthdate: "",
                        gender: "",
                        distance: "",
                        anonymous: false,
                        sms_enabled: false,
                        mobile: "",
                        apparel: ""
                    }}
                    onSubmit={({ bib, first, last, birthdate, gender, distance, anonymous, sms_enabled, mobile, apparel}, { setStatus, setSubmitting }) => {
                        setStatus();
                        // someone else may have taken this bib since the form was opened
                        const other = bibOwner(props.bibs, bib, "")
                        if (other !== null) {
                            setStatus(bibTakenMessage(bib, other));
                            setSubmitting(false);
                            return;
                        }
                        const newPart: Participant = {
                            id: "",
                            age_group: "",
                            bib: bib,
                            first: first,
                            last: last,
                            birthdate: birthdate,
                            gender: gender,
                            distance: distance,
                            anonymous: anonymous,
                            sms_enabled: sms_enabled,
                            mobile: mobile,
                            apparel: apparel
                        }
                        userService.addParticipant(slug, year, newPart, props.lastUpdate())
                            .then(
                                data => {
                                    setSubmitting(false);
                                    if (Object.prototype.hasOwnProperty.call(data.data, 'participant')) {
                                        const partResponse = data.data as AddCheckinParticipantResponse
                                        const changed = partResponse.updated_participants ?? []
                                        changed.push(partResponse.participant)
                                        props.applyUpdates(changed)
                                        setState({
                                            expanded: false
                                        })
                                    } else {
                                        // leave the form open so they can see what went wrong
                                        const errResponse = data.data as ErrorResponse
                                        setStatus(errResponse.message)
                                    }
                                },
                                error => {
                                    setSubmitting(false);
                                    if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                                        const e = error as ErrorWithStatus
                                        setStatus(e.message);
                                    } else {
                                        setStatus("Unable to add the participant.");
                                    }
                                },
                            )
                    }}
                >
                    {({ values, status, isSubmitting }) => {
                        const taken = bibOwner(props.bibs, values.bib, "")
                        return (
                        <Form className="part-form" id={`add-part-form` }>
                            <div className="card key-card">
                                <div className="card-body">
                                    <div>
                                        <div className="row justify-content-center align-items-end g-2">
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="distance-add">Distance</label>
                                                <Field as="select" name="distance" id={`distance-add`} className="form-select form-select-sm">
                                                    <option value=''></option>
                                                    { distances.map((dist) => {
                                                        return (
                                                            <option value={dist}>{dist}</option>
                                                        );
                                                    })}
                                                </Field>
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="bib-add">Bib</label>
                                                <Field name="bib" type="text" id={`bib-add`} className={`chronokeep-input form-control form-control-sm${taken !== null ? ' is-invalid' : ''}`} />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="first-add">First Name</label>
                                                <Field name="first" type="text" id={`first-add`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="last-add">Last Name</label>
                                                <Field name="last" type="text" id={`last-add`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="gender-add">Gender</label>
                                                <Field name="gender" type="text" id={`gender-add`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="birthdate-add">Birthdate</label>
                                                <Field name="birthdate" type="text" id={`birthdate-add`} placeholder="MM/DD/YYYY" className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="anonymous-add">Anonymous</label>
                                                <Field name="anonymous" type="checkbox" id={`anonymous-add`} className="chronkokeep-checkbox" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="sms_enabled-add">Send finish text message?</label>
                                                <Field name="sms_enabled" type="checkbox" id={`sms_enabled-add`} className="chronkokeep-checkbox" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="mobile-add">Mobile Number</label>
                                                <Field name="mobile" type="text" id={`mobile-add`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <label className="chronokeep-label form-label-sm" htmlFor="apparel-add">T-shirt</label>
                                                <Field name="apparel" type="text" id={`apparel-add`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col-sm">
                                                <div className="row g-2 justify-content-center">
                                                    <div className="col-auto">
                                                        {!isSubmitting &&
                                                            <button type="submit" key={`submit-add`} className="btn btn-primary btn-chronokeep" id={`submit-add`}>
                                                                <img src={save} alt="save name" />
                                                            </button> 
                                                        }
                                                        {isSubmitting &&
                                                            <Submitting />
                                                        }
                                                    </div>
                                                    <div className="col-auto">
                                                        <button type="button" key={`undo-add`} id={`undo-add`} onClick={handleClick} className="btn btn-primary btn-chronokeep">
                                                            <img src={undo} alt={`undo changes to participant -add`} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    {taken !== null && status !== bibTakenMessage(values.bib, taken) &&
                                        <div className="alert alert-warning chronokeep-alert">{bibTakenMessage(values.bib, taken)}</div>
                                    }
                                    {status &&
                                        <div className="alert alert-danger chronokeep-alert">{status}</div>
                                    }
                                </div>
                            </div>
                        </Form>
                        );
                    }}
                </Formik>
            </div>
        );
    }
    return (
        <div className="g-2 justify-content-center chronokeep-add-part-holder">
            <div className="col-auto">
                <button className="btn btn-primary btn-chronokeep" onClick={handleClick}>
                    <img src={add} alt="add participant" />
                </button>
            </div>
        </div>
    );
}

export default AddCheckin