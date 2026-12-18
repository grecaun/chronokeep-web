import { lazy } from 'react';

// Each page is its own file, loaded the first time its route is visited, so the site doesn't
// download every page up front. The layout and error page stay in the main file.
export const QRCode = lazy(() => import('./Pages/QRCode'));
export const Awards = lazy(() => import('./Pages/Awards'));
export const Status = lazy(() => import('./Pages/Status'));
export const Person = lazy(() => import('./Pages/Person'));
export const Results = lazy(() => import('./Pages/Results'));
export const Login = lazy(() => import('./Pages/Login'));
export const Logout = lazy(() => import('./Pages/Logout'));
export const Account = lazy(() => import('./Pages/Account'));
export const Events = lazy(() => import('./Pages/Events'));
export const Certificate = lazy(() => import('./Pages/Certificate'));
export const CertificateNoAPI = lazy(() => import('./Pages/Certificate').then(m => ({ default: m.CertificateNoAPI })));
export const Unsubscribe = lazy(() => import('./Pages/Unsubscribe'));
export const Subscribe = lazy(() => import('./Pages/Subscribe'));
export const Checkin = lazy(() => import('./Pages/Checkin'));
export const PNTF = lazy(() => import('./Pages/PNTF'));
export const YTP = lazy(() => import('./Pages/YTP'));
export const SeriesPage = lazy(() => import('./Pages/Series'));
export const TeamResults = lazy(() => import('./Pages/TeamResults'));
export const DoublePage = lazy(() => import('./Pages/Double'));
export const NoCheckQRCode = lazy(() => import('./Pages/NoCheckQRCode'));
export const NorthBendDoublePage = lazy(() => import('./Pages/NorthBendDouble'));
