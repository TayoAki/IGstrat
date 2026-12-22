// Push reminders in the browser. iPhones only allow them once the page is on the Home Screen.
import { api } from './ui.js';

const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const mailOn = document.querySelector('meta[name=mail]')?.content === 'on';
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export function pushState(on) {
  if (ios && !installed()) return 'install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && on ? 'on' : 'off';
}
export async function subscription(create) {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const have = await reg.pushManager.getSubscription();
  if (have || !create) return have;
  const { key } = await api('/push');
  const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
}
// Asks for permission first, straight from the tap, because browsers insist on it.
export async function turnOn() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Reminders are off. You can allow them in your browser settings.');
  try { return await subscription(true); } catch { throw new Error('This browser couldn’t turn on reminders. Try Chrome or Safari.'); }
}
