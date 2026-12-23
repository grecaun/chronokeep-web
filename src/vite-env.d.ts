/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_CHRONOKEEP_ACCESS_TOKEN: string
    readonly VITE_CHRONOKEEP_API_URL: string
    readonly VITE_CHRONOKEEP_REMOTE_URL: string
    // the accounts API's public address, where logging in happens
    readonly VITE_CHRONOKEEP_ACCOUNTS_URL: string
    readonly VITE_BASE_URL: string
    readonly VITE_TEXT_ALERTS?: string
    // the MapLibre style that maps are drawn with
    readonly VITE_MAP_STYLE_URL?: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}