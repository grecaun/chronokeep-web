import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { authenticationService } from './_services/authentication.service';

export function PrivateRoute() {
    const location = useLocation();
    if (!authenticationService.currentUserValue) {
        // not logged in, so redirect to login page with the return url
        return <Navigate to={'/login'} state={{ from: location.pathname }} />
    }
    return <Outlet />;
}
