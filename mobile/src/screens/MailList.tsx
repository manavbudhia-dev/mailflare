import { memo, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { roleOf, type Target } from "../lib/actions";
import { displayName, isStarred, isUnread, locationOf, namesOf, shortDate } from "../lib/format";
import type { EmailRow } from "../lib/types";
import { Avatar, Button, Icon, IconButton } from "../ui/parts";
import { useTheme } from "../ui/theme";

type RowProps = { row: EmailRow; me: string; selected: boolean; selecting: boolean; onOpen: (row: EmailRow) => void; onSelect: (row: EmailRow) => void; onStar: (row: EmailRow) => void };

const Row = memo(function Row({ row, me, selected, selecting, onOpen, onSelect, onStar }: RowProps) {
	const theme = useTheme();
	const unread = isUnread(row);
	const starred = isStarred(row);
	const role = roleOf(locationOf(row));
	const outgoing = role === "sent" || role === "drafts";
	const who = outgoing ? `To: ${namesOf(row.to, me) || "no one yet"}` : displayName(row.from?.[0]);
	const weight = unread ? "700" : "400";
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={{ selected }}
			accessibilityLabel={`${unread ? "Unread. " : ""}${who}. ${row.subject || "No subject"}. ${shortDate(row.receivedAt)}`}
			onPress={() => (selecting ? onSelect(row) : onOpen(row))}
			onLongPress={() => onSelect(row)}
			android_ripple={{ color: theme.border }}
			style={[styles.row, { backgroundColor: selected ? theme.selected : theme.surface }]}
		>
			<Pressable accessibilityLabel={selected ? "Deselect" : "Select"} onPress={() => onSelect(row)} hitSlop={8}>
				{selected ? (
					<View style={[styles.check, { backgroundColor: theme.primary }]}><Icon name="check" size={22} color={theme.onPrimary} /></View>
				) : (
					<Avatar address={outgoing ? row.to?.[0] : row.from?.[0]} />
				)}
			</Pressable>
			<View style={styles.rowText}>
				<View style={styles.line}>
					<Text numberOfLines={1} style={[styles.who, { color: theme.text, fontWeight: weight }]}>{who}</Text>
					{row.hasAttachment && <Icon name="paperclip" size={16} color={theme.secondary} />}
					<Text style={[styles.date, { color: unread ? theme.primary : theme.secondary, fontWeight: weight }]}>{shortDate(row.receivedAt)}</Text>
				</View>
				<View style={styles.line}>
					<View style={{ flex: 1, minWidth: 0 }}>
						<Text numberOfLines={1} style={[styles.subject, { color: theme.text, fontWeight: weight }]}>{row.subject || "(no subject)"}</Text>
						<Text numberOfLines={1} style={[styles.preview, { color: theme.secondary }]}>{row.preview}</Text>
					</View>
					<Pressable accessibilityRole="button" accessibilityLabel={starred ? "Remove star" : "Add star"} hitSlop={12} onPress={() => onStar(row)}>
						<Icon name={starred ? "star" : "star-outline"} size={22} color={starred ? theme.star : theme.secondary} />
					</Pressable>
				</View>
			</View>
		</Pressable>
	);
});

export type ListProps = {
	title: string;
	me: string;
	rows: EmailRow[] | null;
	error: string | null;
	offline: boolean;
	refreshing: boolean;
	hasMore: boolean;
	search: string;
	onSearch: (text: string) => void;
	onMenu: () => void;
	onRefresh: () => void;
	onMore: () => void;
	onOpen: (row: EmailRow) => void;
	onStar: (row: EmailRow) => void;
	selected: string[];
	onSelected: (ids: string[]) => void;
	onMove: (rows: EmailRow[], target: Target) => void;
	onMark: (rows: EmailRow[], read: boolean) => void;
};

export function MailList(props: ListProps) {
	const { rows, selected, onSelected } = props;
	const theme = useTheme();
	const insets = useSafeAreaInsets();
	const [draft, setDraft] = useState(props.search);
	// The back button clears a search from outside this field.
	useEffect(() => setDraft(props.search), [props.search]);
	const chosen = (rows ?? []).filter((row) => selected.includes(row.id));
	const toggle = (row: EmailRow) => onSelected(selected.includes(row.id) ? selected.filter((id) => id !== row.id) : [...selected, row.id]);
	const roles = new Set(chosen.map((row) => roleOf(locationOf(row))));
	const canArchive = [...roles].every((role) => role === "inbox" || role === "folder");
	const canRestore = [...roles].every((role) => role === "archive" || role === "trash" || role === "junk");
	const search = (text: string) => {
		setDraft(text);
		if (!text) props.onSearch("");
	};

	return (
		<View style={{ flex: 1, backgroundColor: theme.background }}>
			<View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: 8 }}>
				{chosen.length > 0 ? (
					<View style={[styles.bar, { backgroundColor: theme.selected }]}>
						<IconButton icon="close" label="Cancel selection" color={theme.text} onPress={() => onSelected([])} />
						<Text style={[styles.barTitle, { color: theme.text }]}>{chosen.length}</Text>
						{canArchive && <IconButton icon="archive-outline" label="Archive" color={theme.text} onPress={() => props.onMove(chosen, "archive")} />}
						{canRestore && <IconButton icon="inbox-arrow-down-outline" label="Move to inbox" color={theme.text} onPress={() => props.onMove(chosen, "inbox")} />}
						{!roles.has("trash") && <IconButton icon="trash-can-outline" label="Move to trash" color={theme.text} onPress={() => props.onMove(chosen, "trash")} />}
						<IconButton
							icon={chosen.some(isUnread) ? "email-open-outline" : "email-outline"}
							label={chosen.some(isUnread) ? "Mark as read" : "Mark as unread"}
							color={theme.text}
							onPress={() => props.onMark(chosen, chosen.some(isUnread))}
						/>
					</View>
				) : (
					<View style={[styles.bar, { backgroundColor: theme.dark ? theme.muted : "#e4ebf7" }]}>
						<IconButton icon="menu" label="Open menu" onPress={props.onMenu} />
						<TextInput
							accessibilityLabel="Search mail"
							placeholder={/inbox/i.test(props.title) ? "Search mail" : `Search in ${props.title}`}
							placeholderTextColor={theme.secondary}
							value={draft}
							onChangeText={search}
							onSubmitEditing={() => props.onSearch(draft)}
							returnKeyType="search"
							autoCorrect={false}
							style={[styles.search, { color: theme.text }]}
						/>
						{draft ? <IconButton icon="close" label="Clear search" onPress={() => search("")} /> : null}
					</View>
				)}
			</View>
			<View style={styles.heading}>
				<Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: theme.text }]}>{props.search ? `Results for “${props.search}”` : props.title}</Text>
				{props.offline && rows && <Text style={{ color: theme.secondary, fontSize: 13 }}>Offline, showing saved mail</Text>}
			</View>
			{rows === null ? (
				<View style={styles.center}>
					{props.error ? (
						<>
							<Text style={[styles.empty, { color: theme.text }]}>{props.error}</Text>
							<Button kind="plain" label="Try again" onPress={props.onRefresh} />
						</>
					) : (
						<ActivityIndicator size="large" color={theme.primary} />
					)}
				</View>
			) : (
				<FlatList
					data={rows}
					keyExtractor={(row) => row.id}
					extraData={selected}
					style={{ backgroundColor: theme.surface }}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 72 }}
					renderItem={({ item }) => <Row row={item} me={props.me} selected={selected.includes(item.id)} selecting={selected.length > 0} onOpen={props.onOpen} onSelect={toggle} onStar={props.onStar} />}
					ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginLeft: 72 }} />}
					refreshControl={<RefreshControl refreshing={props.refreshing} onRefresh={props.onRefresh} colors={[theme.primary]} progressBackgroundColor={theme.surface} />}
					onEndReached={props.onMore}
					onEndReachedThreshold={0.6}
					ListEmptyComponent={<View style={styles.center}><Text style={[styles.empty, { color: theme.secondary }]}>{props.search ? "No mail matches this search." : "No mail here."}</Text></View>}
					ListFooterComponent={props.hasMore ? <ActivityIndicator style={{ margin: 20 }} color={theme.primary} /> : undefined}
				/>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	bar: { minHeight: 52, borderRadius: 26, flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
	barTitle: { flex: 1, fontSize: 18, fontWeight: "500" },
	search: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 12, paddingRight: 12 },
	heading: { paddingHorizontal: 20, paddingBottom: 10, paddingTop: 4, gap: 2 },
	title: { fontSize: 20, fontWeight: "500" },
	row: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 12, gap: 16 },
	rowText: { flex: 1, minWidth: 0, gap: 2 },
	line: { flexDirection: "row", alignItems: "center", gap: 8 },
	who: { flex: 1, fontSize: 16 },
	date: { fontSize: 12 },
	subject: { fontSize: 14, lineHeight: 20 },
	preview: { fontSize: 14, lineHeight: 20 },
	check: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
	empty: { fontSize: 15, textAlign: "center", lineHeight: 22 },
});
