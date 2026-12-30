import { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { normalizeServerUrl, signInWithAppPassword, signInWithCode, signInWithPassword, type SignInResult } from "../lib/auth";
import { loadServer, saveServer } from "../lib/store";
import type { Session } from "../lib/types";
import { Button, Field } from "../ui/parts";
import { useTheme } from "../ui/theme";

export function SignIn({ notice, onSignedIn }: { notice: string | null; onSignedIn: (session: Session) => void }) {
	const theme = useTheme();
	const insets = useSafeAreaInsets();
	const [server, setServer] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [challenge, setChallenge] = useState<{ baseUrl: string; token: string } | null>(null);
	const [appPassword, setAppPassword] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(notice);

	useEffect(() => {
		void loadServer().then((saved) => setServer((current) => current || saved));
	}, []);

	const run = async (attempt: () => Promise<{ baseUrl: string; result: SignInResult }>) => {
		if (busy) return;
		setBusy(true);
		setError(null);
		try {
			const { baseUrl, result } = await attempt();
			await saveServer(baseUrl.replace(/^https:\/\//, ""));
			if ("session" in result) return onSignedIn(result.session);
			setPassword("");
			setChallenge({ baseUrl, token: result.challengeToken });
		} catch (problem) {
			setError(problem instanceof Error ? problem.message : "Sign-in failed.");
		} finally {
			setBusy(false);
		}
	};

	const signIn = () =>
		run(async () => {
			const baseUrl = normalizeServerUrl(server);
			if (!password || (!appPassword && !email.trim())) throw new Error(appPassword ? "Enter the app password." : "Enter your email and password.");
			return { baseUrl, result: appPassword ? await signInWithAppPassword(baseUrl, password) : await signInWithPassword(baseUrl, email, password) };
		});
	const verify = () =>
		run(async () => {
			if (code.trim().length < 6) throw new Error("Enter the 6-digit code or a recovery code.");
			return { baseUrl: challenge!.baseUrl, result: await signInWithCode(challenge!.baseUrl, challenge!.token, code) };
		});

	return (
		<KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}>
				<Image source={require("../../assets/logo.png")} style={styles.logo} accessibilityIgnoresInvertColors />
				<Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{challenge ? "Enter your code" : "Sign in to Mailflare"}</Text>
				{challenge ? (
					<View style={styles.form}>
						<Text style={[styles.hint, { color: theme.secondary }]}>Open your authenticator app, or use one of your recovery codes.</Text>
						<Field label="Code" value={code} onChangeText={setCode} autoFocus autoComplete="one-time-code" onSubmitEditing={verify} />
						{error && <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.danger }]}>{error}</Text>}
						<Button label="Continue" onPress={verify} busy={busy} />
						<Button kind="plain" label="Start again" onPress={() => { setChallenge(null); setCode(""); setError(null); }} />
					</View>
				) : (
					<View style={styles.form}>
						<Field label="Mailflare address" value={server} onChangeText={setServer} placeholder="mail.example.com" keyboardType="url" inputMode="url" />
						{!appPassword && <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />}
						<Field key={String(appPassword)} label={appPassword ? "App password" : "Password"} value={password} onChangeText={setPassword} secret autoComplete="current-password" onSubmitEditing={signIn} />
						{appPassword && <Text style={[styles.hint, { color: theme.secondary }]}>For accounts that use a passkey. In Mailflare on the web, create one under Settings, Account, App passwords.</Text>}
						{error && <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.danger }]}>{error}</Text>}
						<Button label="Sign in" onPress={signIn} busy={busy} />
						<Button kind="plain" label={appPassword ? "Use email and password" : "Use an app password"} onPress={() => { setAppPassword(!appPassword); setPassword(""); setError(null); }} />
					</View>
				)}
			</ScrollView>
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	page: { flexGrow: 1, paddingHorizontal: 24, width: "100%", maxWidth: 480, alignSelf: "center" },
	logo: { width: 64, height: 55, marginBottom: 24 },
	title: { fontSize: 26, fontWeight: "500", marginBottom: 24 },
	form: { gap: 18 },
	hint: { fontSize: 14, lineHeight: 20 },
	error: { fontSize: 14, lineHeight: 20 },
});
