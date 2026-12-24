import { ReactNode, useState } from 'react';
import { HeaderMenuContext, HeaderMenuItem } from '../helpers/headerMenuContext';

// HeaderMenuProvider lets a page put its own links in the header's menu (see headerMenuContext).
export function HeaderMenuProvider(props: { children: ReactNode }) {
    const [items, setItems] = useState<HeaderMenuItem[]>([]);
    return (
        <HeaderMenuContext.Provider value={{ items, setItems }}>
            {props.children}
        </HeaderMenuContext.Provider>
    );
}
