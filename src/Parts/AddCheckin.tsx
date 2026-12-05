import { useState } from "react";
import { AddCheckinProps } from "../Interfaces/props";
import { Formik } from "formik";
import { Participant } from "../Interfaces/types";
import { userService } from "../Auth/_services/user.service";
import { AddCheckinParticipantResponse, ErrorResponse, ErrorWithStatus } from "../Interfaces/responses";
import CheckinCard from "./CheckinCard";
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
                            apparel: apparel,
                            // adding someone here checks them in
                            checked_in: true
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
                        <CheckinCard id="add-part-form" title="New Participant" checkedIn={false} suffix="-add" distances={distances} genders={props.genders} newParticipant={true}
                            bibTaken={taken !== null} isSubmitting={isSubmitting} saveText="save new participant" cancelText="cancel adding participant" close={handleClick}>
                            {taken !== null && status !== bibTakenMessage(values.bib, taken) &&
                                <div className="alert alert-warning chronokeep-alert">{bibTakenMessage(values.bib, taken)}</div>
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
        <div className="chronokeep-add-part-holder">
            <button type="button" className="btn btn-ck-outline" onClick={handleClick}>Add Participant</button>
        </div>
    );
}

export default AddCheckin