// Browser stand-in, used only by the UI tests.
export const enableNotifications = async () => true;
export const disableNotifications = async () => undefined;
export const clearDelivered = async () => undefined;
export const onNotificationTap = (_open: (threadId: string) => void) => () => undefined;
