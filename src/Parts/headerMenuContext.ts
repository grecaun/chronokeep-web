import { createContext, useContext, useEffect } from 'react';

// A HeaderMenuItem is a link a page adds to the header's menu, under that page's own link.
export interface HeaderMenuItem {
    path: string
    name: string
    active: boolean
}

export const HeaderMenuContext = createContext<{ items: HeaderMenuItem[], setItems: (items: HeaderMenuItem[]) => void }>({
    items: [],
    setItems: () => {},
});

// useHeaderMenuItems is the links the page showing now has put in the header's menu.
export function useHeaderMenuItems(): HeaderMenuItem[] {
    return useContext(HeaderMenuContext).items;
}

// useHeaderMenu puts a page's links in the header's menu while the page is showing.
export function useHeaderMenu(items: HeaderMenuItem[]) {
    const setItems = useContext(HeaderMenuContext).setItems;
    // the links are compared by value, so a page can make a new list each time it renders
    const key = JSON.stringify(items);
    useEffect(() => {
        setItems(JSON.parse(key) as HeaderMenuItem[]);
        return () => setItems([]);
    }, [key, setItems]);
}
