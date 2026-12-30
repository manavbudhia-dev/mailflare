import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Settings } from "../lib/store";
import type { Session } from "../lib/types";
import { Button, IconButton } from "../ui/parts";
import { useTheme } from "../ui/theme";

type Props = { session: Session; settings: Settings; onChange: (settings: Settings) => void; onBack: () => void; onSignOut: () => void };

export function SettingsScreen({ session, settings, onChange, onBack, onSignOut }: Props) {
	const theme = useTheme();
	const insets = useSafeAreaInsets();
	const toggle = (key: keyof Settings, title: string, detail: string) => (
		<Pressable accessibilityRole="switch" accessibilityState={{ checked: settings[key] }} accessibilityLabel={title} onPress={() => onChange({ ...settings, [key]: !settings[key] })} style={styles.row}>
			<View style={{ flex: 1 }}>
				<Text style={{ color: theme.text, fontSize: 16 }}>{title}</Text>
				<Text style={[styles.detail, { color: theme.secondary }]}>{detail}</Text>
			</View>
			<Switch importantForAccessibility="no" value={settings[key]} onValueChange={(value) => onChange({ ...settings, [key]: value })} trackColor={{ true: theme.primary, false: theme.border }} thumbColor="#fff" />
		</Pressable>
	);
	return (
		<View style={{ flex: 1, backgroundColor: theme.background }}>
			<View style={[styles.toolbar, { paddingTop: insets.top + 4 }]}>
				<IconButton icon="arrow-left" label="Back" color={theme.text} onPress={onBack} />
				<Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>Settings</Text>
			</View>
			<ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
				<View style={styles.row}>
					<View style={{ flex: 1 }}>
						<Text style={{ color: theme.text, fontSize: 16 }}>{session.email}</Text>
						<Text style={[styles.detail, { color: theme.secondary }]}>{session.baseUrl.replace(/^https?:\/\//, "")}</Text>
					</View>
				</View>
				{toggle("notifications", "New mail notifications", "Checks about every 15 minutes. Android may wait longer to save battery.")}
				{toggle("remoteImages", "Always show images", "Senders can tell when you open an email that loads their images.")}
				<Pressable accessibilityRole="link" onPress={() => Linking.openURL(session.baseUrl)} style={styles.row}>
					<View style={{ flex: 1 }}>
						<Text style={{ color: theme.text, fontSize: 16 }}>Open Mailflare on the web</Text>
						<Text style={[styles.detail, { color: theme.secondary }]}>To write email and change account settings</Text>
					</View>
				</Pressable>
				<View style={{ padding: 20 }}><Button label="Sign out" onPress={onSignOut} /></View>
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	toolbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4, paddingBottom: 8 },
	title: { fontSize: 20, fontWeight: "500", marginLeft: 4 },
	row: { flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 20, paddingVertical: 14, minHeight: 56 },
	detail: { fontSize: 13, lineHeight: 19, marginTop: 2 },
});
