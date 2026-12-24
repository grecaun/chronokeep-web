import { Link, useParams, useSearchParams } from 'react-router-dom';
import Loading from '../Parts/Loading';
import ErrorMsg from '../Parts/ErrorMsg';
import { SubscribeLoader } from '../loaders/subscribe';
import { useDocumentTitle } from '../helpers/useDocumentTitle';

function Subscribe() {
    const params = useParams();
    const [searchParams] = useSearchParams();
    const state = SubscribeLoader(params, searchParams.get('token'));
    useDocumentTitle(state.error === true ? null : `Chronokeep - Subscribe`);
    if (state.error === true) {
        return (
            <ErrorMsg status={state.status} message={state.message} />
        )
    }
    if (state.loading === true) {
        return (
            <Loading />
        );
    }
    if (state.success) {
        return (
            <div className="mx-auto sm-max-width text-center container-md border border-light p-5 pt-4">
                <h1 className="text-important display-4">Success!</h1>
                <div className="list-group justify-content-center flex-column mt-4">
                    <p>Thanks for letting us send you emails at {state.email}.</p>
                    <p>If you change your mind <Link to={`/unsubscribe/${state.email}`}>click here</Link> to let us know not to send you emails.</p>
                </div>
            </div>
        );
    } else {
        return (
            <div className="container-lg lg-max-width shadow">
                <h2 className="text-important text-primary">Something went wrong and we were unable to remove you from our list of people not to email.</h2>
            </div>
        )
    }
}

export default Subscribe;