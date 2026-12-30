import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { AppState } from "react-native";
import { isSignedOut } from "./jmap";
import { checkNewMail } from "./new-mail";
import { loadSession, loadSettings } from "./store";

const TASK = "check-new-mail";
const CHANNEL = "new-mail";

// Defined at module level: Android starts the app without any screen to run it.
TaskManager.defineTask(TASK, async () => {
	try {
		// While the app is open the list refreshes itself.
		if (AppState.currentState === "active") return BackgroundTask.BackgroundTaskResult.Success;
		const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
		if (!session || !settings.notifications) return BackgroundTask.BackgroundTaskResult.Success;
		for (const notice of await checkNewMail(session)) {
			await Notifications.scheduleNotificationAsync({
				content: { title: notice.title, body: notice.body, data: notice.threadId ? { threadId: notice.threadId } : {} },
				trigger: { channelId: CHANNEL },
			});
		}
		return BackgroundTask.BackgroundTaskResult.Success;
	} catch (error) {
		return isSignedOut(error) ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
	}
});

/** Returns false when the user has blocked notifications for the app. */
export async function enableNotifications(): Promise<boolean> {
	// Android 13 only shows the permission prompt once a channel exists.
	await Notifications.setNotificationChannelAsync(CHANNEL, { name: "New mail", importance: Notifications.AndroidImportance.HIGH });
	const { granted } = await Notifications.requestPermissionsAsync();
	if (!granted) return false;
	await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
	return true;
}

export async function disableNotifications(): Promise<void> {
	if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK);
	await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
}

export const clearDelivered = () => Notifications.dismissAllNotificationsAsync().catch(() => undefined);

/** Calls back with the conversation behind a tapped notification, including the one that opened the app. */
export function onNotificationTap(open: (threadId: string) => void): () => void {
	const handle = (response: Notifications.NotificationResponse | null) => {
		const threadId = response?.notification.request.content.data?.threadId;
		if (typeof threadId === "string") open(threadId);
	};
	const last = Notifications.getLastNotificationResponse();
	if (last) {
		Notifications.clearLastNotificationResponse();
		handle(last);
	}
	const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
		Notifications.clearLastNotificationResponse();
		handle(response);
	});
	return () => subscription.remove();
}
