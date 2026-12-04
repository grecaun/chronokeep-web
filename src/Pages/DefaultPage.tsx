import { Outlet, useLocation } from "react-router-dom";
import Header from "../Parts/Header";
import Footer from "../Parts/Footer";
import { LiveProvider } from "../Parts/LiveStatus";
import { HeaderMenuProvider } from "../Parts/HeaderMenu";

function DefaultPage() {
    const location = useLocation();
    const pageName = location.pathname.split("/")[1];
    return (
        <LiveProvider>
            <HeaderMenuProvider>
                <div>
                    <Header page={pageName} />
                    <Outlet />
                    <Footer />
                </div>
            </HeaderMenuProvider>
        </LiveProvider>
    )
}

export default DefaultPage