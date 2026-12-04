import { useState } from "react"
import { CheckinRowProps } from "../Interfaces/props"
import { Field, Form, Formik } from "formik"
import { Participant } from "../Interfaces/types"
import { userService } from "../Auth/_services/user.service"
import { AddCheckinParticipantResponse, ErrorResponse, ErrorWithStatus } from "../Interfaces/responses"
import save from '/img/sd-card.svg';
import undo from '/img/undo.svg';
import Submitting from "./Submitting"
import { bibOwner, bibTakenMessage } from "./BibOwner"

function CheckinRow(props: CheckinRowProps) {
    // editedAt remembers which version of the participant the form was opened with
    const [state, setState] = useState({ expanded: false, editedAt: 0 })

    const handleClick = () => {
        setState({
            expanded: !state.expanded,
            editedAt: props.participant.updated_at ?? 0
        })
    }
    const part = props.participant
    const distances = Array.from(props.distances)
    const slug = props.event.slug
    const year = props.year.year
    if (state.expanded) {
        return (
            <div className="part-forms part-shared" key={`${part.id}`}>
                <Formik
                    enableReinitialize={false}
                    initialValues={{
                        bib: part.bib,
                        first: part.first,
                        last: part.last,
                        birthdate: part.birthdate,
                        gender: part.gender,
                        distance: part.distance,
                        anonymous: part.anonymous,
                        sms_enabled: part.sms_enabled,
                        mobile: part.mobile,
                        apparel: part.apparel
                    }}
                    onSubmit={({ bib, first, last, birthdate, gender, distance, anonymous, sms_enabled, mobile, apparel}, { setStatus, setSubmitting }) => {
                        setStatus();
                        // someone else may have taken this bib since the form was opened
                        const other = bibOwner(props.bibs, bib, part.id)
                        if (other !== null) {
                            setStatus(bibTakenMessage(bib, other));
                            setSubmitting(false);
                            return;
                        }
                        const newPart: Participant = {
                            id: part.id,
                            age_group: part.age_group,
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
                        userService.updateParticipant(slug, year, newPart, props.lastUpdate())
                            .then(
                                data => {
                                    setSubmitting(false);
                                    if (Object.prototype.hasOwnProperty.call(data.data, 'participant')) {
                                        const partResponse = data.data as AddCheckinParticipantResponse
                                        const changed = partResponse.updated_participants ?? []
                                        changed.push(partResponse.participant)
                                        props.applyUpdates(changed)
                                        setState({
                                            expanded: false,
                                            editedAt: 0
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
                                        setStatus("Unable to save the participant.");
                                    }
                                },
                            )
                    }}
                >
                    {({ values, status, isSubmitting }) => {
                        const taken = bibOwner(props.bibs, values.bib, part.id)
                        const changedElsewhere = (part.updated_at ?? 0) !== state.editedAt
                        return (
                        <Form className="part-form" id={`part-form-${part.id}` }>
                            <div className="card key-card">
                                <div className="card-body">
                                    <div>
                                        <div className="row justify-content-center align-items-end g-2">
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`distance${part.id}`}>Distance</label>
                                                <Field as="select" name="distance" id={`distance${part.id}`} className="form-select form-select-sm">
                                                    { distances.map((dist) => {
                                                        return (
                                                            <option value={dist}>{dist}</option>
                                                        );
                                                    })}
                                                </Field>
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`bib${part.id}`}>Bib</label>
                                                <Field name="bib" type="text" id={`bib${part.id}`} className={`chronokeep-input form-control form-control-sm${taken !== null ? ' is-invalid' : ''}`} />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`first${part.id}`}>First Name</label>
                                                <Field name="first" type="text" id={`first${part.id}`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`last${part.id}`}>Last Name</label>
                                                <Field name="last" type="text" id={`last${part.id}`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`gender${part.id}`}>Gender</label>
                                                <Field name="gender" type="text" id={`gender${part.id}`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`birthdate${part.id}`}>Birthdate</label>
                                                <Field name="birthdate" type="text" id={`birthdate${part.id}`} placeholder="MM/DD/YYYY" className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`anonymous${part.id}`}>Anonymous</label>
                                                <Field name="anonymous" type="checkbox" id={`anonymous${part.id}`} className="chronkokeep-checkbox" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`sms_enabled${part.id}`}>Send finish text message?</label>
                                                <Field name="sms_enabled" type="checkbox" id={`sms_enabled${part.id}`} className="chronkokeep-checkbox" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`mobile${part.id}`}>Mobile Number</label>
                                                <Field name="mobile" type="text" id={`mobile${part.id}`} className="chronokeep-input form-control form-control-sm" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <label className="chronokeep-label form-label-sm" htmlFor={`apparel${part.id}`}>T-shirt</label>
                                                <Field name="apparel" type="text" id={`apparel${part.id}`} className="chronokeep-input form-control form-control-sm" disabled="true" />
                                            </div>
                                            <div className="col-lg chronokeep-part-col">
                                                <div className="row g-2 justify-content-center">
                                                    <div className="col-auto">
                                                        {!isSubmitting &&
                                                            <button type="submit" key={`submit${part.id}`} className="btn btn-primary btn-chronokeep" id={`submit${part.id}`}>
                                                                <img src={save} alt="save name" />
                                                            </button> 
                                                        }
                                                        {isSubmitting &&
                                                            <Submitting />
                                                        }
                                                    </div>
                                                    <div className="col-auto">
                                                        <button type="button" key={`undo${part.id}`} id={`undo${part.id}`} onClick={handleClick} className="btn btn-primary btn-chronokeep">
                                                            <img src={undo} alt={`undo changes to participant ${part.id}`} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    {taken !== null && status !== bibTakenMessage(values.bib, taken) &&
                                        <div className="alert alert-warning chronokeep-alert">{bibTakenMessage(values.bib, taken)}</div>
                                    }
                                    {changedElsewhere === true &&
                                        <div className="alert alert-warning chronokeep-alert">{`Someone else changed this participant while you were editing (bib ${part.bib.length > 0 ? part.bib : 'none'}). Saving will replace their changes.`}</div>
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
        <div className="part-label part-shared" key={`${part.id}`} onClick={handleClick}>
            <div className='part-name-holder shadow-sm border border-light' id={`part-label-${part.id}`}>{`${part.first} ${part.last}`}{part.bib.length > 0 && <span className="text-muted ms-2">{`Bib ${part.bib}`}</span>}</div>
        </div>
    );
}

export default CheckinRow