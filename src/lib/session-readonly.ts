import { getContext, setContext } from 'svelte';

// A cancelled or completed service session is read-only: components disable only the controls that save data,
// while reload, paging and "check upload result" stay usable. Provided by the Antrean page.
const key = Symbol('safar-session-readonly');
export const provideSessionReadonly = (readonly: () => boolean) => setContext(key, readonly);
export const sessionReadonly = () => getContext<(() => boolean) | undefined>(key) ?? (() => false);

// Completing the service is done from the payment block; the Antrean page records it so the session turns read-only.
const completedKey = Symbol('safar-session-completed');
export const provideSessionCompleted = (onCompleted: (completedAt: string) => void) => setContext(completedKey, onCompleted);
export const sessionCompleted = () => getContext<((completedAt: string) => void) | undefined>(completedKey) ?? (() => {});
