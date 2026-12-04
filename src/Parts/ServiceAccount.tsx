import { userService } from '../Auth/_services/user.service';
import ErrorMsg from './ErrorMsg';
import KeyInfo from './KeyInfo';
import Loading from './Loading';
import NewKey from './NewKey';
import Modal from './Modal';
import { Navigate } from 'react-router-dom';
import { Key, Service } from '../Interfaces/types'
import { AccountPageState } from '../Interfaces/states';
import { ErrorWithStatus } from '../Interfaces/responses';
import { AccountLoader } from '../loaders/account';
import EventList from './EventList';
import LinkedAccounts from './LinkedAccounts';

function hideModal(state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    setState({
        ...state,
        show: false,
        deleteKey: null,
        childKey: null
    })
}

function remove(key: Key, child: KeyInfo, state: AccountPageState, setState: React.Dispatch<React.SetStateAction<AccountPageState>>) {
    setState({
        ...state,
        show: true,
        deleteKey: key,
        childKey: child,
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
                    childKey: null,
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
                    childKey: null,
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

// ServiceAccount is the Results or Remote part of the account page: what that API keeps for the
// account, which is its keys, and on results its events and linked accounts.
function ServiceAccount(props: { service: Service }) {
    const service = props.service;
    const {state, setState} = AccountLoader(service);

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
    const linkingAllowed = state.account.type === "admin" || state.account.type === "paid"
    const events = state.events
    const linked = state.linked
    return (
        <div className="account-container">
            { service === "results" && linkingAllowed && linked &&
                <LinkedAccounts accounts={linked} />
            }
            { service === "results" && events && events.length > 0 &&
                <EventList events={events} />
            }
            { notRegistration &&
                <div className="key-info-container">
                    <h4 className="text-center">Keys</h4>
                    <Modal id="keys-modal" show={state.show} handleClose={() => { hideModal(state, setState) }} save={() => {deleteKey(service, state, setState)}} title="Warning" text="Deletion of this key is permanent." saveText="Delete" />
                    <NewKey addKey={(key: Key) => add(key, state, setState)} page={service} />
                    {
                        keys.map(key => {
                            return (
                                <KeyInfo keyItem={key} key={key.value} addKey={(key) => add(key, state, setState)} remove={(key, childKey) => remove(key, childKey, state, setState)} page={service} />
                            )
                        })
                    }
                </div>
            }
        </div>
    );
}

export default ServiceAccount;
