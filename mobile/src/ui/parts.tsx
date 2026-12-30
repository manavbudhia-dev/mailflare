import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import type { ComponentProps } from "react";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native";
import { displayName } from "../lib/format";
import type { Address } from "../lib/types";
import { avatarColor, useTheme } from "./theme";

export type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
export const Icon = MaterialCommunityIcons;

export function IconButton({ icon, label, onPress, color, disabled }: { icon: IconName; label: string; onPress: () => void; color?: string; disabled?: boolean }) {
	const theme = useTheme();
	return (
		<Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} android_ripple={{ color: theme.border, borderless: true, radius: 22 }} style={styles.iconButton}>
			<Icon name={icon} size={24} color={disabled ? theme.border : color ?? theme.secondary} />
		</Pressable>
	);
}

export function Button({ label, onPress, busy, kind = "primary" }: { label: string; onPress: () => void; busy?: boolean; kind?: "primary" | "plain" }) {
	const theme = useTheme();
	const primary = kind === "primary";
	return (
		<Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onPress} android_ripple={{ color: theme.border }} style={[styles.button, primary && { backgroundColor: theme.primary }]}>
			{busy ? <ActivityIndicator color={primary ? theme.onPrimary : theme.primary} /> : <Text style={[styles.buttonText, { color: primary ? theme.onPrimary : theme.primary }]}>{label}</Text>}
		</Pressable>
	);
}

export function Field({ label, secret, ...input }: TextInputProps & { label: string; secret?: boolean }) {
	const theme = useTheme();
	const [shown, setShown] = useState(false);
	const [focused, setFocused] = useState(false);
	return (
		<View style={styles.field}>
			<Text style={[styles.fieldLabel, { color: theme.secondary }]}>{label}</Text>
			<View style={[styles.fieldBox, { backgroundColor: theme.surface, borderColor: focused ? theme.primary : theme.border }]}>
				<TextInput
					accessibilityLabel={label}
					autoCapitalize="none"
					autoCorrect={false}
					placeholderTextColor={theme.secondary}
					{...input}
					secureTextEntry={secret && !shown}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					style={[styles.fieldInput, { color: theme.text }]}
				/>
				{secret && <IconButton icon={shown ? "eye-off-outline" : "eye-outline"} label={shown ? "Hide password" : "Show password"} onPress={() => setShown(!shown)} />}
			</View>
		</View>
	);
}

export function Avatar({ address, size = 40 }: { address: Address | null | undefined; size?: number }) {
	const letter = [...displayName(address).replace(/[^\p{L}\p{N}]/gu, "")][0]?.toUpperCase() ?? "?";
	return (
		<View importantForAccessibility="no-hide-descendants" style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(address?.email ?? "") }]}>
			<Text style={[styles.avatarText, { fontSize: size * 0.45 }]}>{letter}</Text>
		</View>
	);
}

export type Snack = { text: string; action?: { label: string; run: () => void } };
export function Snackbar({ snack, bottom }: { snack: Snack | null; bottom: number }) {
	const theme = useTheme();
	if (!snack) return null;
	return (
		<View accessibilityLiveRegion="polite" style={[styles.snack, { backgroundColor: theme.snack, bottom: bottom + 16 }]}>
			<Text style={[styles.snackText, { color: theme.snackText }]}>{snack.text}</Text>
			{snack.action && (
				<Pressable accessibilityRole="button" onPress={snack.action.run} hitSlop={12} style={styles.snackAction}>
					<Text style={[styles.buttonText, { color: theme.snackAction }]}>{snack.action.label}</Text>
				</Pressable>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
	button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 24, alignItems: "center", justifyContent: "center", overflow: "hidden" },
	buttonText: { fontSize: 15, fontWeight: "600" },
	field: { gap: 6 },
	fieldLabel: { fontSize: 14 },
	fieldBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 8, minHeight: 52 },
	fieldInput: { flex: 1, minWidth: 0, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
	avatar: { alignItems: "center", justifyContent: "center" },
	avatarText: { color: "#fff", fontWeight: "500" },
	snack: { position: "absolute", left: 16, right: 16, minHeight: 48, borderRadius: 8, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, elevation: 6 },
	snackText: { flex: 1, fontSize: 14 },
	snackAction: { marginLeft: 16 },
});
