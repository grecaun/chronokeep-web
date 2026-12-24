import { ErrorProps } from '../Interfaces/props';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

function ErrorMsg(props: ErrorProps) {
    const status = props.status;
    const message = props.message;
    useDocumentTitle(status === 404 ? `Chronokeep - 404 - Off Course` : `Chronokeep - ${ status }`);
    if (status === 404) {
        return (
            <div className="container-lg lg-max-width mx-auto text-center p-5">
                <div className="display-1 text-important">{status}</div>
                <div className="h3">You appear to be off course.</div>
            </div>
        );
    }
    return (
        <div className="container-lg lg-max-width mx-auto text-center p-5">
            <div className="display-1 text-important">{status}</div>
            <div className="h3">Something went wrong. Please contact the site administrator for assistance.</div>
            { message !== null &&
                <div className="h6">{message}</div>
                }
        </div>
    )
}

export default ErrorMsg;
