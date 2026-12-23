/** "18:00" the way this phone writes times. */
export const nice = (time: string) => new Date(`2020-01-01T${time}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
