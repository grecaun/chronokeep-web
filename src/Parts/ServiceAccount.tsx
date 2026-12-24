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
import { useEffect } from 'react';
import { markFeature } from '../helpers/features';

type SetState = React.Dispatch<React.SetStateAction<AccountPageState>>;

function hideModal(setState: SetState) {
    setState(prev => ({
        ...prev,
        show: false,
        deleteKey: null,
    }))
}

function remove(key: Key, setState: SetState) {
    setState(prev => ({
        ...prev,
        show: true,
        deleteKey: key,
        message: null,
    }))
}

function deleteKey(service: Service, key: Key, setState: SetState) {
    userService.deleteAPIKey(key.value, service)
       .then(
            // delete was successful
            () => {
                setState(prev => ({
                    ...prev,
                    keys: prev.keys.filter(k => k.value !== key.value),
                    show: false,
                    deleteKey: null,
                }))
            },
            // failed, so the key's still there, and so is everything else on the page
            error => {
                let msg = 'Unable to delete the key.'
                if (Object.prototype.hasOwnProperty.call(error, 'message')) {
                    const err = error as ErrorWithStatus;
                    msg = err.message;
                }
                setState(prev => ({
                    ...prev,
                    show: false,
                    deleteKey: null,
                    message: msg
                }))
            });
}

function add(key: Key, setState: SetState) {
    setState(prev => ({
        ...prev,
        keys: [...prev.keys, key]
    }))
}

// ServiceAccount shows the keys results or remote keeps for the account. The account's events are
// in AccountEvents.
function ServiceAccount(props: { service: Service }) {
    const service = props.service;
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
    return (
        <div className="account-container">
            { notRegistration &&
                <>
                    { state.message !== null &&
                        <div className="alert alert-danger chronokeep-alert text-center m-2">{state.message}</div>
                    }
                    <KeysCard service={service} keys={keys} addKey={(key: Key) => add(key, setState)} remove={(key: Key) => remove(key, setState)} />
                    {/* after the card, so the card starts at the top like the other sections */}
                    <Modal id="keys-modal" show={state.show} handleClose={() => { hideModal(setState) }} save={() => { if (state.deleteKey !== null) { deleteKey(service, state.deleteKey, setState) } }} title="Warning" text="Deletion of this key is permanent." saveText="Delete" />
                </>
            }
        </div>
    );
}

export default ServiceAccount;
