import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "../Parts/Header";
import Footer from "../Parts/Footer";
import { LiveProvider } from "../Parts/LiveStatus";
import { HeaderMenuProvider } from "../Parts/HeaderMenu";
import Loading from "../Parts/Loading";

function DefaultPage() {
    const location = useLocation();
    const pageName = location.pathname.split("/")[1];
    return (
        <LiveProvider>
            <HeaderMenuProvider>
                <div>
                    <Header page={pageName} />
                    {/* a page's file loads the first time it's visited */}
                    <Suspense fallback={<Loading />}>
                        <Outlet />
                    </Suspense>
                    <Footer />
                </div>
            </HeaderMenuProvider>
        </LiveProvider>
    )
}

export default DefaultPage