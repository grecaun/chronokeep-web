import { Field, Formik } from "formik";
import * as Yup from 'yup';
import { userService } from "../Auth/_services/user.service";
import { ErrorWithStatus, ModifyEventResponse } from "../Interfaces/responses";
import { Event, EventYear } from "../Interfaces/types";
import FormModal, { TextField } from "./FormModal";

// the kinds of race an event can be, as results knows them
const eventTypes = [
    { value: 'distance', text: 'Distance' },
    { value: 'time', text: 'Time' },
    { value: 'backyardultra', text: 'Backyard Ultra' },
    { value: 'mixed', text: 'Mixed (Each Distance Has Its Own)' },
];

// which time places people in a year's results
const rankingTypes = [
    { value: 'gun', text: 'Gun Time' },
    { value: 'chip', text: 'Chip Time' },
    { value: 'mixed', text: 'Mixed (Top 3 by Gun Time)' },
];

// localInput turns a time from the API into what a date and time field shows, in the viewer's time
// zone, or an empty string if it isn't a time.
function localInput(dateTime: string): string {
    const date = new Date(dateTime);
    if (isNaN(date.getTime())) {
        return '';
    }
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function errorMessage(error: unknown): string | undefined {
    let output: string | undefined = undefined;
    if (error !== null && typeof error === 'object' && Object.prototype.hasOwnProperty.call(error, 'message')) {
        output = (error as ErrorWithStatus).message;
    }
    return output;
}

// EditEventModal changes an event's details and those of one of its years, the one picked from the
// list, which with the event's name is its title. An event without any years only has its own
// details. Only what was changed is saved, and onSaved gets the event and year as they are
// afterward. The slug says which event it is, so it's shown but can't be changed.
function EditEventModal(props: { event: Event, year: EventYear | null, handleClose: () => void, onSaved: (event: Event, year: EventYear | null) => void }) {
    const event = props.event;
    const year = props.year;
    return (
        <Formik
            initialValues={{
                name: event.name,
                cert_name: event.cert_name,
                website: event.website,
                image: event.image,
                contact_email: event.contact_email,
                type: event.type,
                access_restricted: event.access_restricted,
                date_time: year !== null ? localInput(year.date_time) : '',
                days_allowed: year?.days_allowed ?? 0,
                ranking_type: year?.ranking_type ?? 'gun',
            }}
            validationSchema={Yup.object().shape({
                name: Yup.string().required('Name is required').matches(/^[A-Za-z'0-9\s/&]+$/, "Only letters, numbers, spaces, ', / and & are allowed"),
                website: Yup.string().url('Invalid website'),
                image: Yup.string().url('Invalid image address'),
                contact_email: Yup.string().email('Invalid email format'),
                date_time: year !== null ? Yup.string().required('Date is required') : Yup.string(),
                days_allowed: Yup.number().integer('Must be a whole number').min(0, 'Can\'t be less than 0'),
            })}
            onSubmit={(values, { setStatus, setSubmitting }) => {
                setStatus();
                const changed: Event = {
                    ...event,
                    name: values.name.trim(),
                    cert_name: values.cert_name.trim(),
                    website: values.website.trim(),
                    image: values.image.trim(),
                    contact_email: values.contact_email.trim(),
                    type: values.type,
                    access_restricted: values.access_restricted,
                };
                const eventChanged = changed.name !== event.name || changed.cert_name !== event.cert_name
                    || changed.website !== event.website || changed.image !== event.image
                    || changed.contact_email !== event.contact_email || changed.type !== event.type
                    || changed.access_restricted !== event.access_restricted;
                const daysAllowed = Number(values.days_allowed);
                const yearChanged = year !== null && (localInput(year.date_time) !== values.date_time
                    || year.days_allowed !== daysAllowed || year.ranking_type !== values.ranking_type);
                let saving: Promise<{ event: Event, year: EventYear | null }> = Promise.resolve({ event: event, year: year });
                if (eventChanged) {
                    saving = userService.updateEvent(changed).then(data => {
                        // the response doesn't say when the event's most recent year is, so that's kept
                        const saved = (data.data as ModifyEventResponse).event;
                        return { event: { ...saved, recent_time: event.recent_time }, year: year };
                    });
                }
                if (year !== null && yearChanged) {
                    // the field doesn't show seconds, so the time is only changed when it was edited
                    const dateTime = new Date(localInput(year.date_time) === values.date_time ? year.date_time : values.date_time).toISOString();
                    saving = saving.then(saved => userService.updateEventYear(event.slug, year.year, dateTime, daysAllowed, values.ranking_type)
                        .then(() => ({ event: saved.event, year: { ...year, date_time: dateTime, days_allowed: daysAllowed, ranking_type: values.ranking_type } })));
                }
                saving.then(
                    saved => {
                        setSubmitting(false);
                        props.onSaved(saved.event, saved.year);
                        props.handleClose();
                    },
                    error => {
                        setStatus(errorMessage(error) ?? 'Unable To Save Event');
                        setSubmitting(false);
                    }
                );
            }}
            >
            {({ errors, status, touched, isSubmitting }) => (
                <FormModal id="edit-event" title={year !== null ? `${year.year} ${event.name}` : event.name} saveText="Save" isSubmitting={isSubmitting} status={status as string | undefined} handleClose={props.handleClose}>
                    <TextField name="name" label="Name" type="text" id="edit-event-name" error={errors.name} touched={touched.name} />
                    <div className="ck-form-pair">
                        <TextField name="cert_name" label="Certificate Name" type="text" id="edit-event-cert-name" error={errors.cert_name} touched={touched.cert_name} />
                        <div>
                            <label className="chronokeep-label form-label-sm" htmlFor="edit-event-slug">Slug</label>
                            <input id="edit-event-slug" className="chronokeep-input form-control form-control-sm" value={event.slug} disabled readOnly />
                        </div>
                    </div>
                    <div className="ck-form-pair">
                        <TextField name="website" label="Website" type="url" id="edit-event-website" error={errors.website} touched={touched.website} />
                        <TextField name="image" label="Image" type="url" id="edit-event-image" error={errors.image} touched={touched.image} />
                    </div>
                    <div className="ck-form-pair">
                        <TextField name="contact_email" label="Contact Email" type="email" id="edit-event-contact-email" error={errors.contact_email} touched={touched.contact_email} />
                        <div>
                            <label className="chronokeep-label form-label-sm" htmlFor="edit-event-type">Type</label>
                            <Field name="type" as="select" id="edit-event-type" className="chronokeep-input form-select form-select-sm">
                                { eventTypes.map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                            </Field>
                        </div>
                    </div>
                    {/* centered on its own line, like the switches on a check-in card */}
                    <div className="ck-switches">
                        <div className="form-check form-switch ck-switch">
                            <Field name="access_restricted" type="checkbox" role="switch" id="edit-event-restricted" className="form-check-input" />
                            <label className="form-check-label" htmlFor="edit-event-restricted">Restricted</label>
                        </div>
                    </div>
                    { year === null &&
                        <div className="ck-note">This event doesn't have any years yet.</div>
                    }
                    { year !== null &&
                        <>
                            <TextField name="date_time" label="Date" type="datetime-local" id="edit-event-date" error={errors.date_time} touched={touched.date_time} />
                            <div className="ck-form-pair">
                                <TextField name="days_allowed" label="Days Allowed" type="number" id="edit-event-days" error={errors.days_allowed} touched={touched.days_allowed} />
                                <div>
                                    <label className="chronokeep-label form-label-sm" htmlFor="edit-event-ranking">Ranking</label>
                                    <Field name="ranking_type" as="select" id="edit-event-ranking" className="chronokeep-input form-select form-select-sm">
                                        { rankingTypes.map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                    </Field>
                                </div>
                            </div>
                        </>
                    }
                </FormModal>
            )}
        </Formik>
    )
}

export default EditEventModal;
