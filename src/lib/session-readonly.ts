import { getContext, setContext } from 'svelte';

// A cancelled service session is read-only: components disable only the controls that save data,
// while reload, paging and "check upload result" stay usable. Provided by the Antrean page.
const key = Symbol('safar-session-readonly');
export const provideSessionReadonly = (readonly: () => boolean) => setContext(key, readonly);
export const sessionReadonly = () => getContext<(() => boolean) | undefined>(key) ?? (() => false);
