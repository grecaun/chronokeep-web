import { useState } from "react"
import { CheckinRowProps } from "../Interfaces/props"
import { Formik } from "formik"
import { Participant } from "../Interfaces/types"
import { userService } from "../Auth/_services/user.service"
import { AddCheckinParticipantResponse, ErrorResponse, ErrorWithStatus } from "../Interfaces/responses"
import CheckinCard, { CheckedInMark } from "./CheckinCard"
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
                            apparel: apparel,
                            // saving someone here checks them in
                            checked_in: true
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
                        <CheckinCard id={`part-form-${part.id}`} title={`${part.first} ${part.last}`} checkedIn={part.checked_in === true} suffix={part.id} distances={distances} genders={props.genders} newParticipant={false}
                            bibTaken={taken !== null} isSubmitting={isSubmitting} saveText={`save ${part.first} ${part.last}`} cancelText={`cancel editing ${part.first} ${part.last}`} close={handleClick}>
                            {taken !== null && status !== bibTakenMessage(values.bib, taken) &&
                                <div className="alert alert-warning chronokeep-alert">{bibTakenMessage(values.bib, taken)}</div>
                            }
                            {changedElsewhere === true &&
                                <div className="alert alert-warning chronokeep-alert">{`Someone else changed this participant while you were editing (bib ${part.bib.length > 0 ? part.bib : 'none'}). Saving will replace their changes.`}</div>
                            }
                            {status &&
                                <div className="alert alert-danger chronokeep-alert">{status}</div>
                            }
                        </CheckinCard>
                        );
                    }}
                </Formik>
            </div>
        );
    }
    
    return (
        <div className="part-label part-shared" key={`${part.id}`}>
            {/* only the card opens the form, not the space beside it, and it looks like the top of the form */}
            <button type="button" className="part-name-holder" id={`part-label-${part.id}`} onClick={handleClick}>
                <span className="ck-checkin-title">{`${part.first} ${part.last}`}<CheckedInMark participant={part} /></span>
                { part.bib.length > 0 &&
                    <span className="part-name-bib">{`Bib ${part.bib}`}</span>
                }
            </button>
        </div>
    );
}

export default CheckinRow