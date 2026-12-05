import { userService } from '../Auth/_services/user.service';
import ErrorMsg from './ErrorMsg';
import Loading from './Loading';
import KeysCard from './KeysCard';
import Modal from './Modal';
import { Navigate } from 'react-router-dom';
import { Key, Service } from '../Interfaces/types'
import { AccountPageState } from '../Interfaces/states';
import { ErrorWithStatus } from '../Interfaces/responses';
import { AccountLoader } from '../loaders/account';
import EventList from './EventList';
import { useEffect } from 'react';
import { markFeature } from './features';

function hideModal(state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    setState({
        ...state,
        show: false,
        deleteKey: null,
    })
}

function remove(key: Key, state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    setState({
        ...state,
        show: true,
        deleteKey: key,
    })
}

function deleteKey(service: Service, state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    const key = state.deleteKey;
    userService.deleteAPIKey(key!.value, service)
       .then(
            // delete was successful
            () => {
                const keys = state.keys;
                const newKeys = []
                let i = 0;
                while (i < keys.length) {
                    if (keys[i].value !== key!.value) {
                        newKeys.push(keys[i])
                    }
                    i++;
                }
                setState({
                    ...state,
                    keys: newKeys,
                    show: false,
                    deleteKey: null,
                })
            },
            // failed
            error => {
                let msg: string | null = null
                if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                    const err = error as ErrorWithStatus;
                    msg = err.message;
                }
                const keys = state.keys;
                const newKeys = []
                let i = 0;
                while (i < keys.length) {
                    if (keys[i].value !== key!.value) {
                        newKeys.push(keys[i])
                    }
                    i++;
                }
                setState({
                    ...state,
                    show: false,
                    keys: newKeys,
                    deleteKey: null,
                    error: true,
                    message: msg
                })
            });
}

function add(key: Key, state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    const newKeys = [...state.keys]
    newKeys.push(key);
    setState({
        ...state,
        keys: newKeys
    })
}

// ServiceAccount shows one part of what results or remote keeps for the account: its keys, or on
// results its events.
function ServiceAccount(props: { service: Service, part: 'keys' | 'events' }) {
    const service = props.service;
    const part = props.part;
    const {state, setState} = AccountLoader(service);
    // the account page only shows once the accounts API has taken the login, so remote failing means
    // remote isn't working, and the account page hides it
    const remoteFailed = 'remote' === service && state.error === true;
    useEffect(() => {
        if (remoteFailed === true) {
            markFeature('remote', false);
        }
    }, [remoteFailed]);

    if (remoteFailed === true) {
        return (
            <Loading />
        )
    }
    if (state.error === true && [401, 403].indexOf(state.status) !== -1) {
        return <Navigate to={'/login'} />
    }
    if (state.error === true) {
        return (
            <ErrorMsg status={state.status} message={state.message} />
        )
    }
    if (state.loading === true) {
        return (
            <Loading />
        )
    }
    const keys = state.keys;
    const notRegistration = state.account.type !== "registration";
    const events = state.events
    if (part === 'events') {
        return (
            <div className="account-container">
                { events.length > 0 &&
                    <EventList events={events} />
                }
                { events.length === 0 &&
                    <div className="text-center">No events yet.</div>
                }
            </div>
        );
    }
    return (
        <div className="account-container">
            { notRegistration &&
                <>
                    <KeysCard service={service} keys={keys} addKey={(key: Key) => add(key, state, setState)} remove={(key: Key) => remove(key, state, setState)} />
                    {/* after the card, so the card starts at the top like the other sections */}
                    <Modal id="keys-modal" show={state.show} handleClose={() => { hideModal(state, setState) }} save={() => {deleteKey(service, state, setState)}} title="Warning" text="Deletion of this key is permanent." saveText="Delete" />
                </>
            }
        </div>
    );
}

export default ServiceAccount;
