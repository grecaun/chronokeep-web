import './style.css'

import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, Navigate, RouterProvider, } from "react-router-dom";
import { PrivateRoute } from './Auth/PrivateRoute';
import Error from './Pages/Error';
import DefaultPage from './Pages/DefaultPage';
import Loading from './Parts/Loading';
import {
  QRCode,
  Awards,
  Status,
  Person,
  Results,
  Login,
  Logout,
  Account,
  Events,
  Certificate,
  CertificateNoAPI,
  Unsubscribe,
  Subscribe,
  Checkin,
  PNTF,
  YTP,
  SeriesPage,
  TeamResults,
  DoublePage,
  NoCheckQRCode,
  NorthBendDoublePage,
} from './lazyPages';

const router = createBrowserRouter([
  {
    path: '/certificate/:slug/:year/:bib',
    element: <Suspense fallback={<Loading />}><Certificate /></Suspense>
  },
  {
    path: '/certificate/:name/:event/:time/:date',
    element: <Suspense fallback={<Loading />}><CertificateNoAPI /></Suspense>
  },
  {
    element: <DefaultPage />,
    errorElement: <Error />,
    children:
    [
      {
        path: '/unsubscribe/:email',
        element: <Unsubscribe />
      },
      {
        path: '/subscribe/:email',
        element: <Subscribe />
      },
      {
        path: '/awards/:slug/:year?',
        element: <Awards />
      },
      {
        path: '/awards/:slug/:year?/qr',
        element: <QRCode page='awards' />
      },
      {
        path: '/results/:slug/:year?/status/qr',
        element: <QRCode page='status' />
      },
      {
        path: '/results/:slug/:year?/status',
        element: <Status />
      },
      {
        path: '/results/:slug/:year?/qr',
        element: <QRCode page='results' />
      },
      {
        path: '/:page/:slug/:year/:bib',
        element: <Person />
      },
      {
        path: '/results/:slug/:year?',
        element: <Results />
      },
      {
        path: '/checkin/:slug/:year?',
        element: <Checkin />
      },
      {
        path: '/checkin/:slug/:year?/qr',
        element: <QRCode page='registration' />
      },
      {
        path: '/series/:slug/:year?',
        element: <SeriesPage />
      },
      {
        path: '/series/:slug/:year?/qr',
        element: <QRCode page='series' />
      },
      {
        path: '/double/:slug/:year?',
        element: <DoublePage />
      },
      {
        path: '/nbd/:slug/:year?',
        element: <NorthBendDoublePage />
      },
      {
        path: '/double/:slug/:year?/qr',
        element: <NoCheckQRCode />
      },
      {
        path: '/pntf/:slug/:year?',
        element: <PNTF page='pntf' />
      },
      {
        path: '/pntf/:slug/:year?/qr',
        element: <QRCode page='pntf' />
      },
      {
        path: '/pntf-awards/:slug/:year?',
        element: <PNTF page='pntf-awards' />
      },
      {
        path: '/pntf-awards/:slug/:year?/qr',
        element: <QRCode page='pntf-awards' />
      },
      {
        path: '/ytp-awards/:slug/:year?',
        element: <YTP page='ytp-awards'/>
      },
      {
        path: '/ytp-awards/:slug/:year?/qr',
        element: <QRCode page='ytp-awards' />
      },
      {
        path: '/ytp-series/:slug/:year?',
        element: <YTP page='ytp-series'/>
      },
      {
        path: '/ytp-series/:slug/:year?/qr',
        element: <QRCode page='ytp-series' />
      },
      {
        path: '/pntf-youth/:slug/:year?',
        element: <YTP page='pntf-youth'/>
      },
      {
        path: '/pntf-youth/:slug/:year?/qr',
        element: <QRCode page='pntf-youth' />
      },
      {
        path: '/team-results/:slug/:year?',
        element: <TeamResults />
      },
      {
        path: '/team-results/:slug/:year?/qr',
        element: <QRCode page='team-results' />
      },
      {
        // remote used to have its own login and account page; they're part of the account page now
        path: '/remote/logout',
        element: <Navigate to='/logout' replace />
      },
      {
        path: '/remote/*',
        element: <Navigate to='/account/remote' replace />
      },
      {
        path: '/account?/login',
        element: <Login />
      },
      {
        path: '/logout',
        element: <Logout />
      },
      {
        path: '/account',
        element: <PrivateRoute />,
        children:
        [
          {
            path: "",
            element: <Account />
          },
          {
            path: ":section",
            element: <Account />
          },
        ]
      },
      {
        path: '/',
        element: <Events />
      },
    ]
  },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router}/>
  </React.StrictMode>,
)
