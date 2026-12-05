import { useEffect, useState } from 'react';
import { Formik, Field, Form } from 'formik';
import { userService } from '../Auth/_services/user.service';
import save from '/img/check.svg';
import trash from '/img/trash3.svg';
import cancel from '/img/x.svg';
import edit from '/img/pencil-square.svg';
import add from '/img/plus.svg';
import Icon from './Icon';
import Submitting from './Submitting';
import { Key, Service } from '../Interfaces/types';
import { ErrorResponse, ModifyKeyResponse, ErrorWithStatus } from '../Interfaces/responses';

// keyTypes are the types a key can have. Remote names them for what they're used for.
function keyTypes(service: Service): { value: string, text: string }[] {
    if (service === 'remote') {
        return [
            { value: "read", text: "Read Only" },
            { value: "write", text: "Timing System" },
            { value: "delete", text: "Admin" },
        ];
    }
    return [
        { value: "read", text: "Read" },
        { value: "write", text: "Write" },
        { value: "delete", text: "Delete" },
    ];
}

function typeName(service: Service, type: string): string {
    let output = type;
    for (const t of keyTypes(service)) {
        if (t.value === type) {
            output = t.text;
        }
    }
    return output;
}

function errorMessage(error: unknown): string | undefined {
    let output: string | undefined = undefined;
    if (error !== null && typeof error === 'object' && Object.prototype.hasOwnProperty.call(error, 'message')) {
        output = (error as ErrorWithStatus).message;
    }
    return output;
}

// copyText puts text on the clipboard. Browsers that won't let the page use the clipboard API, such
// as on a page that isn't served over HTTPS, get the text copied from a hidden text box instead.
function copyText(text: string): Promise<void> {
    const fallback = () => {
        const box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.appendChild(box);
        box.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(box);
        if (!copied) {
            throw new Error('Unable to copy');
        }
    };
    if (navigator.clipboard === undefined) {
        return new Promise(resolve => {
            fallback();
            resolve();
        });
    }
    return navigator.clipboard.writeText(text).catch(fallback);
}

// KeyValue shows a key, and copies it when it's clicked, saying for a moment whether that worked.
function KeyValue(props: { value: string }) {
    const [copied, setCopied] = useState<boolean | null>(null);
    useEffect(() => {
        if (copied === null) {
            return;
        }
        const timer = setTimeout(() => setCopied(null), 2000);
        return () => clearTimeout(timer);
    }, [copied]);
    return (
        <>
            <button type="button" className="key-value key-copy" title="Click to copy" aria-label={`copy key ${props.value}`}
                onClick={() => {
                    copyText(props.value).then(
                        () => setCopied(true),
                        () => setCopied(false),
                    );
                }}>
                {props.value}
            </button>
            { copied !== null &&
                <span className="key-copied">{copied ? "Copied" : "Unable to copy"}</span>
            }
        </>
    )
}

// KeyRow is one key in the table: the key itself in a row across the whole table, which copies it
// when clicked, then a row with its name, type and the rest. Those are shown as text until the edit button is
// clicked, which turns them into fields that can be changed and saved.
function KeyRow(props: { service: Service, keyItem: Key, remove: (key: Key) => void }) {
    const service = props.service;
    const [key, setKey] = useState<Key>(props.keyItem);
    const [editing, setEditing] = useState(false);
    const hasHosts = service === 'results';
    return (
        <Formik
            enableReinitialize={true}
            initialValues={{
                name: key.name,
                type: key.type,
                allowedHosts: key.allowed_hosts,
                validUntil: key.valid_until === null ? '' : key.valid_until,
            }}
            onSubmit={({ name, type, allowedHosts, validUntil }, { setStatus, setSubmitting }) => {
                setStatus();
                const newKey: Key = {
                    value: key.value,
                    name: name,
                    type: type,
                    allowed_hosts: allowedHosts,
                    valid_until: validUntil
                }
                userService.updateAPIKey(newKey, service)
                    .then(
                        data => {
                            if (Object.prototype.hasOwnProperty.call(data.data, 'key')) {
                                const keyResponse = data.data as ModifyKeyResponse
                                setKey(keyResponse.key);
                                setEditing(false);
                            } else {
                                const errResponse = data.data as ErrorResponse
                                setStatus(errResponse.message)
                            }
                            setSubmitting(false);
                        },
                        error => {
                            setSubmitting(false);
                            setStatus(errorMessage(error));
                        }
                    )
            }}
        >
            {({ status, isSubmitting, resetForm }) => (
                <Form role="rowgroup" className="ck-key" id={`key-form${key.value}`}>
                    <div role="row" className="ck-table-row ck-key-value-row">
                        <div role="cell" className="ck-cell ck-key-value-cell">
                            <KeyValue value={key.value} />
                        </div>
                    </div>
                    <div role="row" className="ck-table-row">
                        <div role="cell" className="ck-cell" data-label="Name">
                            { editing &&
                                <>
                                    <label className="visually-hidden" htmlFor={`name${key.value}`}>Name</label>
                                    <Field name="name" type="text" id={`name${key.value}`} className="chronokeep-input form-control form-control-sm" />
                                </>
                            }
                            { !editing &&
                                <div className="ck-value">{key.name}</div>
                            }
                        </div>
                        <div role="cell" className="ck-cell" data-label="Type">
                            { editing &&
                                <>
                                    <label className="visually-hidden" htmlFor={`type${key.value}`}>Type</label>
                                    <Field as="select" name="type" id={`type${key.value}`} className="chronokeep-input form-select form-select-sm">
                                        { keyTypes(service).map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                                    </Field>
                                </>
                            }
                            { !editing &&
                                <div className="ck-value">{typeName(service, key.type)}</div>
                            }
                        </div>
                        { hasHosts &&
                            <div role="cell" className="ck-cell" data-label="Allowed Hosts">
                                { editing &&
                                    <>
                                        <label className="visually-hidden" htmlFor={`hosts${key.value}`}>Allowed Hosts</label>
                                        <Field name="allowedHosts" type="text" id={`hosts${key.value}`} placeholder="Any" className="chronokeep-input form-control form-control-sm" />
                                    </>
                                }
                                { !editing &&
                                    <div className="ck-value">
                                        { key.allowed_hosts !== '' && key.allowed_hosts }
                                        { key.allowed_hosts === '' && <span className="ck-muted">Any</span> }
                                    </div>
                                }
                            </div>
                        }
                        <div role="cell" className="ck-cell" data-label="Valid Until">
                            { editing &&
                                <>
                                    <label className="visually-hidden" htmlFor={`valid${key.value}`}>Valid Until</label>
                                    <Field name="validUntil" type="text" id={`valid${key.value}`} placeholder="Never" className="chronokeep-input form-control form-control-sm" />
                                </>
                            }
                            { !editing &&
                                <div className="ck-value">
                                    { key.valid_until !== null && key.valid_until !== '' && key.valid_until }
                                    { (key.valid_until === null || key.valid_until === '') && <span className="ck-muted">Never</span> }
                                </div>
                            }
                        </div>
                        <div role="cell" className="ck-actions">
                            {/* while editing, edit becomes save and delete becomes cancel */}
                            { editing && !isSubmitting &&
                                <button type="submit" className="btn ck-icon-button" id={`submit${key.value}`} title="Save">
                                    <Icon src={save} alt={`save key ${key.value}`} />
                                </button>
                            }
                            { editing && isSubmitting &&
                                <Submitting />
                            }
                            { editing &&
                                <button type="button" id={`cancel${key.value}`} title="Cancel" disabled={isSubmitting} onClick={() => {
                                    resetForm();
                                    setEditing(false);
                                }} className="btn ck-icon-button">
                                    <Icon src={cancel} alt={`cancel editing key ${key.value}`} />
                                </button>
                            }
                            { !editing &&
                                <button type="button" id={`edit${key.value}`} title="Edit" onClick={() => setEditing(true)} className="btn ck-icon-button">
                                    <Icon src={edit} alt={`edit key ${key.value}`} />
                                </button>
                            }
                            { !editing &&
                                <button type="button" id={`del${key.value}`} title="Delete" onClick={() => { props.remove(key) }} className="btn ck-icon-button">
                                    <Icon src={trash} alt={`delete key ${key.value}`} />
                                </button>
                            }
                        </div>
                        { status &&
                            <div role="cell" className="ck-row-message alert alert-danger chronokeep-alert">{status}</div>
                        }
                    </div>
                </Form>
            )}
        </Formik>
    )
}

// NewKeyRow is the last row of the table, where a key is added.
function NewKeyRow(props: { service: Service, addKey: (key: Key) => void }) {
    const service = props.service;
    const hasHosts = service === 'results';
    return (
        <Formik
            initialValues={{
                name: '',
                type: 'read',
                allowedHosts: '',
                validUntil: '',
            }}
            onSubmit={({ name, type, allowedHosts, validUntil }, { setStatus, setSubmitting, resetForm }) => {
                setStatus();
                const newKey: Key = {
                    value: '',
                    name: name,
                    type: type,
                    allowed_hosts: allowedHosts,
                    valid_until: validUntil
                }
                userService.addAPIKey(newKey, service)
                    .then(
                        data => {
                            setSubmitting(false);
                            if (Object.prototype.hasOwnProperty.call(data.data, 'key')) {
                                const keyResponse = data.data as ModifyKeyResponse
                                props.addKey(keyResponse.key);
                                resetForm();
                            } else {
                                const errResponse = data.data as ErrorResponse
                                setStatus(errResponse.message)
                            }
                        },
                        error => {
                            setSubmitting(false);
                            setStatus(errorMessage(error));
                        }
                    )
            }}
        >
            {({ status, isSubmitting }) => (
                <Form role="row" className="ck-table-row ck-table-add" id="key-form-new">
                    <div role="cell" className="ck-cell" data-label="Name">
                        <label className="visually-hidden" htmlFor="name-new">Name</label>
                        <Field name="name" type="text" id="name-new" placeholder="New key name" className="chronokeep-input form-control form-control-sm" />
                    </div>
                    <div role="cell" className="ck-cell" data-label="Type">
                        <label className="visually-hidden" htmlFor="type-new">Type</label>
                        <Field as="select" name="type" id="type-new" className="chronokeep-input form-select form-select-sm">
                            { keyTypes(service).map(t => <option value={t.value} key={t.value}>{t.text}</option>) }
                        </Field>
                    </div>
                    { hasHosts &&
                        <div role="cell" className="ck-cell" data-label="Allowed Hosts">
                            <label className="visually-hidden" htmlFor="hosts-new">Allowed Hosts</label>
                            <Field name="allowedHosts" type="text" id="hosts-new" placeholder="Any" className="chronokeep-input form-control form-control-sm" />
                        </div>
                    }
                    <div role="cell" className="ck-cell" data-label="Valid Until">
                        <label className="visually-hidden" htmlFor="valid-new">Valid Until</label>
                        <Field name="validUntil" type="text" id="valid-new" placeholder="Never" className="chronokeep-input form-control form-control-sm" />
                    </div>
                    <div role="cell" className="ck-actions">
                        { !isSubmitting &&
                            <button type="submit" className="btn ck-icon-button" id="submit-new" title="Add key">
                                <Icon src={add} alt="add key" />
                            </button>
                        }
                        { isSubmitting &&
                            <Submitting />
                        }
                    </div>
                    { status &&
                        <div role="cell" className="ck-row-message alert alert-danger chronokeep-alert">{status}</div>
                    }
                </Form>
            )}
        </Formik>
    )
}

// KeysCard is one card holding a table of the account's keys on results or remote, with the column
// names shown once at the top and a row at the bottom for adding a key.
function KeysCard(props: { service: Service, keys: Key[], addKey: (key: Key) => void, remove: (key: Key) => void }) {
    const service = props.service;
    const hasHosts = service === 'results';
    return (
        <div className="card chronokeep-card ck-table-card">
            <h3 className="card-header chronokeep-card-header text-center text-important">Keys</h3>
            <div role="table" aria-label="Keys" className={'ck-table ' + (hasHosts ? 'key-table-hosts' : 'key-table')}>
                <div role="row" className="ck-table-head">
                    <div role="columnheader" className="ck-head-value">Name</div>
                    <div role="columnheader" className="ck-head-value">Type</div>
                    { hasHosts && <div role="columnheader" className="ck-head-value">Allowed Hosts</div> }
                    <div role="columnheader" className="ck-head-value">Valid Until</div>
                    <div role="columnheader"></div>
                </div>
                { props.keys.map(key => (
                    <KeyRow service={service} keyItem={key} remove={props.remove} key={key.value} />
                ))}
                <NewKeyRow service={service} addKey={props.addKey} />
            </div>
        </div>
    )
}

export default KeysCard;
