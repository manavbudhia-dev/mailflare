import { useEffect, useRef } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, View as Box } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mailboxLabel } from "../lib/format";
import type { Mailbox, Role, View } from "../lib/types";
import { Icon, type IconName } from "../ui/parts";
import { useTheme } from "../ui/theme";

export const roleIcons: Record<Role, IconName> = {
	inbox: "inbox-outline",
	drafts: "file-document-outline",
	sent: "send-outline",
	archive: "archive-outline",
	junk: "alert-octagon-outline",
	trash: "trash-can-outline",
};

type Props = { mailboxes: Mailbox[]; accountId: string | null; view: View; onView: (view: View) => void; onSettings: () => void; onClose: () => void };

export function Drawer({ mailboxes, accountId, view, onView, onSettings, onClose }: Props) {
	const theme = useTheme();
	const insets = useSafeAreaInsets();
	const slide = useRef(new Animated.Value(0)).current;
	useEffect(() => {
		Animated.timing(slide, { toValue: 1, duration: 180, useNativeDriver: true }).start();
	}, [slide]);

	const accounts = mailboxes.filter((box) => !box.parentId);
	const children = mailboxes.filter((box) => box.parentId === accountId);
	const inboxOf = (id: string) => mailboxes.find((box) => box.parentId === id && box.role === "inbox");
	const item = (key: string, icon: IconName, label: string, selected: boolean, count: number, onPress: () => void) => (
		<Pressable key={key} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} android_ripple={{ color: theme.border }} style={[styles.item, selected && { backgroundColor: theme.selected }]}>
			<Icon name={icon} size={22} color={selected ? theme.primary : theme.secondary} />
			<Text numberOfLines={1} style={[styles.label, { color: theme.text, fontWeight: selected ? "600" : "400" }]}>{label}</Text>
			{count > 0 && <Text style={[styles.count, { color: theme.text }]}>{count}</Text>}
		</Pressable>
	);
	const boxItem = (box: Mailbox) =>
		item(box.id, box.role ? roleIcons[box.role] : "folder-outline", box.name, view.kind === "mailbox" && view.id === box.id, box.unreadEmails, () => onView({ kind: "mailbox", id: box.id }));
	const folders = children.filter((box) => !box.role);

	return (
		<Box style={StyleSheet.absoluteFill}>
			<Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000", opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 0.4] }) }]}>
				<Pressable accessibilityLabel="Close menu" style={{ flex: 1 }} onPress={onClose} />
			</Animated.View>
			<Animated.View style={[styles.panel, { backgroundColor: theme.background, paddingTop: insets.top, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-320, 0] }) }] }]}>
				<ScrollView contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 12 }}>
					{accounts.length > 1 && (
						<>
							<Text style={[styles.heading, { color: theme.secondary }]}>Mailboxes</Text>
							{item("all", "inbox-multiple-outline", "All inboxes", view.kind === "all-inboxes", accounts.reduce((sum, box) => sum + (inboxOf(box.id)?.unreadEmails ?? 0), 0), () => onView({ kind: "all-inboxes" }))}
							{accounts.map((box) => {
								const inbox = inboxOf(box.id);
								return item(`account-${box.id}`, "at", mailboxLabel(box).address, view.kind !== "all-inboxes" && box.id === accountId, inbox?.unreadEmails ?? 0, () => inbox && onView({ kind: "mailbox", id: inbox.id }));
							})}
						</>
					)}
					{accountId && (
						<>
							<Text numberOfLines={1} style={[styles.heading, { color: theme.secondary }]}>{mailboxLabel(accounts.find((box) => box.id === accountId) ?? accounts[0]).address}</Text>
							{children.filter((box) => box.role === "inbox").map(boxItem)}
							{item("starred", "star-outline", "Starred", view.kind === "starred", 0, () => onView({ kind: "starred", accountMailboxId: accountId }))}
							{children.filter((box) => box.role && box.role !== "inbox").map(boxItem)}
							{folders.length > 0 && <Text style={[styles.heading, { color: theme.secondary }]}>Folders</Text>}
							{folders.map(boxItem)}
						</>
					)}
					<Box style={[styles.rule, { backgroundColor: theme.border }]} />
					{item("settings", "cog-outline", "Settings", false, 0, onSettings)}
				</ScrollView>
			</Animated.View>
		</Box>
	);
}

const styles = StyleSheet.create({
	panel: { position: "absolute", top: 0, bottom: 0, left: 0, width: 304, maxWidth: "86%" },
	heading: { fontSize: 13, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 },
	item: { minHeight: 48, borderRadius: 24, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 16, overflow: "hidden" },
	label: { flex: 1, fontSize: 15 },
	count: { fontSize: 13, fontWeight: "600" },
	rule: { height: StyleSheet.hairlineWidth, marginVertical: 12 },
});
