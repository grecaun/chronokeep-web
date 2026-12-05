import { useEffect, useRef } from "react";
import { Field, Form } from "formik";
import Icon from "./Icon";
import Submitting from "./Submitting";
import save from '/img/check.svg';
import cancel from '/img/x.svg';

// CheckinField is one field on a check-in card, with a small label right above it. With choices it's a
// box that suggests them but takes anything typed in too.
function CheckinField(props: { name: string, label: string, suffix: string, placeholder?: string, disabled?: boolean, invalid?: boolean, choices?: string[] }) {
    const id = `${props.name}${props.suffix}`;
    return (
        <div>
            <label className="ck-field-label" htmlFor={id}>{props.label}</label>
            <Field name={props.name} type="text" id={id} placeholder={props.placeholder} disabled={props.disabled} list={props.choices ? `${id}-choices` : undefined}
                autoComplete={props.choices ? 'off' : undefined}
                className={'chronokeep-input form-control form-control-sm' + (props.invalid === true ? ' is-invalid' : '')} />
            { props.choices &&
                <datalist id={`${id}-choices`}>
                    { props.choices.map(choice => <option value={choice} key={choice} />) }
                </datalist>
            }
        </div>
    )
}

// CheckinSwitch is a yes or no field on a check-in card.
function CheckinSwitch(props: { name: string, label: string, suffix: string }) {
    return (
        <div className="form-check form-switch ck-switch">
            <Field name={props.name} type="checkbox" role="switch" id={`${props.name}${props.suffix}`} className="form-check-input" />
            <label className="form-check-label" htmlFor={`${props.name}${props.suffix}`}>{props.label}</label>
        </div>
    )
}

// CheckedInMark is the green check beside the name of someone who's been checked in.
export function CheckedInMark(props: { participant: { checked_in?: boolean } }) {
    let output = null;
    if (props.participant.checked_in === true) {
        output = (
            <span className="ck-checked-in" title="Checked in">
                <Icon src={save} alt="checked in" />
            </span>
        );
    }
    return output;
}

// CheckinCard is the form for a participant on the check-in page, used both to add one and to change
// one: a header with whose it is and the save and cancel buttons, a field to a line, then the switches
// centered at the bottom. suffix keeps each card's ids apart, since several can be open at once.
// children are the messages between the fields and the switches.
function CheckinCard(props: { id: string, title: string, checkedIn: boolean, suffix: string, distances: string[], genders: string[], newParticipant: boolean, bibTaken: boolean, isSubmitting: boolean, saveText: string, cancelText: string, close: () => void, children: React.ReactNode }) {
    const card = useRef<HTMLDivElement>(null);
    // when it opens, scroll so all of it shows, or as much as fits from its top on a small screen
    useEffect(() => {
        const element = card.current;
        if (element !== null) {
            const fits = element.getBoundingClientRect().height <= window.innerHeight;
            element.scrollIntoView?.({ block: fits ? 'nearest' : 'start', behavior: 'smooth' });
        }
    }, []);
    return (
        <Form className="part-form" id={props.id}>
            <div className="card ck-checkin-card" ref={card}>
                <div className="card-header ck-checkin-header">
                    <span className="ck-checkin-title">{props.title}<CheckedInMark participant={{ checked_in: props.checkedIn }} /></span>
                    <div className="ck-actions">
                        { !props.isSubmitting &&
                            <button type="submit" className="btn ck-icon-button" id={`submit${props.suffix}`} title="Save">
                                <Icon src={save} alt={props.saveText} />
                            </button>
                        }
                        { props.isSubmitting &&
                            <Submitting />
                        }
                        <button type="button" className="btn ck-icon-button" id={`undo${props.suffix}`} title="Cancel" disabled={props.isSubmitting} onClick={props.close}>
                            <Icon src={cancel} alt={props.cancelText} />
                        </button>
                    </div>
                </div>
                <div className="card-body ck-checkin-fields">
                    <div>
                        <label className="ck-field-label" htmlFor={`distance${props.suffix}`}>Distance</label>
                        <Field as="select" name="distance" id={`distance${props.suffix}`} className="form-select form-select-sm">
                            { props.newParticipant &&
                                <option value=''></option>
                            }
                            { props.distances.map(dist => <option value={dist} key={dist}>{dist}</option>) }
                        </Field>
                    </div>
                    <CheckinField name="bib" label="Bib" suffix={props.suffix} invalid={props.bibTaken} />
                    <CheckinField name="first" label="First Name" suffix={props.suffix} />
                    <CheckinField name="last" label="Last Name" suffix={props.suffix} />
                    <CheckinField name="gender" label="Gender" suffix={props.suffix} choices={props.genders} />
                    <CheckinField name="birthdate" label="Birthdate" suffix={props.suffix} placeholder="MM/DD/YYYY" />
                    <CheckinField name="mobile" label="Mobile Number" suffix={props.suffix} />
                    {/* the shirt is only chosen when someone's added */}
                    <CheckinField name="apparel" label="T-shirt" suffix={props.suffix} disabled={!props.newParticipant} />
                    {props.children}
                    <div className="ck-switches">
                        <CheckinSwitch name="anonymous" label="Anonymous" suffix={props.suffix} />
                        <CheckinSwitch name="sms_enabled" label="Send Texts" suffix={props.suffix} />
                    </div>
                </div>
            </div>
        </Form>
    )
}

export default CheckinCard;
