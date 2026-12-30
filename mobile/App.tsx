import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { revoke } from "./src/lib/auth";
import { clearFiles } from "./src/lib/files";
import { disableNotifications } from "./src/lib/notifications";
import { clearSession, defaultSettings, loadSession, loadSettings, saveSession, type Settings } from "./src/lib/store";
import type { Session } from "./src/lib/types";
import { Mail } from "./src/screens/Mail";
import { SignIn } from "./src/screens/SignIn";
import { useTheme } from "./src/ui/theme";

export default function App() {
	const theme = useTheme();
	const [ready, setReady] = useState(false);
	const [session, setSession] = useState<Session | null>(null);
	const [settings, setSettings] = useState<Settings>(defaultSettings);
	const [notice, setNotice] = useState<string | null>(null);

	useEffect(() => {
		void Promise.all([loadSession(), loadSettings()]).then(([savedSession, savedSettings]) => {
			setSession(savedSession);
			setSettings(savedSettings);
			setReady(true);
		});
	}, []);

	const forget = useCallback(async (reason: string | null) => {
		setNotice(reason);
		setSession(null);
		setSettings(defaultSettings);
		await disableNotifications().catch(() => undefined);
		await clearSession();
		clearFiles();
	}, []);

	const signOut = useCallback(async () => {
		if (session) void revoke(session);
		await forget(null);
	}, [session, forget]);
	const revoked = useCallback(() => void forget("You were signed out. Sign in again to see your mail."), [forget]);

	return (
		<SafeAreaProvider>
			<StatusBar style={theme.dark ? "light" : "dark"} />
			<View style={{ flex: 1, backgroundColor: theme.background }}>
				{ready &&
					(session ? (
						<Mail key={session.accountId} session={session} settings={settings} onSettings={setSettings} onSignOut={signOut} onRevoked={revoked} />
					) : (
						<SignIn
							notice={notice}
							onSignedIn={async (next) => {
								await saveSession(next);
								setNotice(null);
								setSession(next);
							}}
						/>
					))}
			</View>
		</SafeAreaProvider>
	);
}
