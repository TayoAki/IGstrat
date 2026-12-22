/** Browsers have no locked storage. This is only for looking at the app on a computer. */
export const load = (name: string) => localStorage.getItem(name);
export const save = (name: string, value: string) => localStorage.setItem(name, value);
export const drop = (name: string) => localStorage.removeItem(name);
