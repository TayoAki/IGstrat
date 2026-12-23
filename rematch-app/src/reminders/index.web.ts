/** Browsers can't set a reminder for later, so the web version only remembers the choice. */
export { useReminding } from './chosen';
export { nice } from './nice';
export const allow = async () => true;
export const useReminders = (_signedIn: boolean) => {};
