import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { markThreads, roleOf, type Target } from "../lib/actions";
import { attachmentDataUri, openAttachment, shareAttachment } from "../lib/files";
import { bodyOf, displayName, fileSize, isStarred, isUnread, linkify, locationOf, longDate, namesOf, shortDate } from "../lib/format";
import { buildDocument, hasRemoteImages, isSafeLink } from "../lib/html";
import { fetchThread, isSignedOut } from "../lib/jmap";
import { readThread, writeThread } from "../lib/store";
import type { Address, Attachment, EmailFull, EmailRow, Session } from "../lib/types";
import { HtmlView } from "../ui/HtmlView";
import { Avatar, Button, Icon, IconButton, type IconName } from "../ui/parts";
import { useTheme } from "../ui/theme";

const MAX_INLINE_IMAGE = 5 * 1024 * 1024;

const fileIcon = (type: string): IconName => {
	if (type.startsWith("image/")) return "file-image-outline";
	if (type === "application/pdf") return "file-pdf-box";
	if (/sheet|excel|csv/.test(type)) return "file-table-outline";
	if (/zip|compressed|rar/.test(type)) return "folder-zip-outline";
	return "file-outline";
};

function openLink(url: string, onError: (text: string) => void) {
	if (isSafeLink(url)) Linking.openURL(url).catch(() => onError("No app on this phone can open that link."));
}

const addressLine = (list: Address[] | null) => (list ?? []).map((item) => (item.name ? `${item.name} <${item.email}>` : item.email)).join(", ");

type MessageProps = { email: EmailFull; session: Session; open: boolean; onToggle: () => void; remoteImages: boolean; onError: (text: string) => void };

function Message({ email, session, open, onToggle, remoteImages, onError }: MessageProps) {
	const theme = useTheme();
	const [details, setDetails] = useState(false);
	const [showImages, setShowImages] = useState(false);
	const [inlineImages, setInlineImages] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState<string | null>(null);
	const { html, text, truncated } = bodyOf(email);
	const sender = email.from?.[0];

	const embedded = useMemo(() => (html ? email.attachments.filter((item) => item.cid && item.type.startsWith("image/") && item.size <= MAX_INLINE_IMAGE && html.includes(`cid:${item.cid}`)) : []), [email, html]);
	const files = email.attachments.filter((item) => !embedded.includes(item));
	useEffect(() => {
		if (!open || !embedded.length) return;
		let live = true;
		void Promise.all(embedded.map(async (item) => [item.cid!, await attachmentDataUri(session, item).catch(() => "")] as const)).then((entries) => {
			if (live) setInlineImages(Object.fromEntries(entries.filter(([, uri]) => uri)));
		});
		return () => {
			live = false;
		};
	}, [open, embedded, session]);

	const allowed = remoteImages || showImages;
	const document = useMemo(() => (html && open ? buildDocument(html, { remoteImages: allowed, inlineImages }) : null), [html, open, allowed, inlineImages]);
	const blocked = !!html && !allowed && hasRemoteImages(html);

	const withFile = async (attachment: Attachment, action: typeof openAttachment) => {
		if (busy) return;
		setBusy(attachment.blobId);
		await action(session, attachment).catch((error) => onError(error instanceof Error ? error.message : "The attachment could not be opened."));
		setBusy(null);
	};

	return (
		<View style={[styles.message, { backgroundColor: theme.surface, borderColor: theme.border }]}>
			<Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} android_ripple={{ color: theme.border }} style={styles.head}>
				<Avatar address={sender} />
				<View style={{ flex: 1, minWidth: 0 }}>
					<View style={styles.line}>
						<Text numberOfLines={1} style={[styles.sender, { color: theme.text, fontWeight: isUnread(email) ? "700" : "500" }]}>{displayName(sender)}</Text>
						{isStarred(email) && <Icon name="star" size={16} color={theme.star} />}
						<Text style={{ fontSize: 12, color: theme.secondary }}>{shortDate(email.receivedAt)}</Text>
					</View>
					{open ? (
						<Pressable accessibilityRole="button" accessibilityLabel="Show addresses" onPress={() => setDetails(!details)} hitSlop={8} style={styles.to}>
							<Text numberOfLines={1} style={{ fontSize: 13, color: theme.secondary, flexShrink: 1 }}>to {namesOf([...(email.to ?? []), ...(email.cc ?? [])], session.email) || "undisclosed recipients"}</Text>
							<Icon name={details ? "chevron-up" : "chevron-down"} size={16} color={theme.secondary} />
						</Pressable>
					) : (
						<Text numberOfLines={1} style={{ fontSize: 13, color: theme.secondary }}>{email.preview}</Text>
					)}
				</View>
			</Pressable>
			{open && (
				<>
					{details && (
						<View style={[styles.details, { backgroundColor: theme.muted }]}>
							{([["From", addressLine(email.from)], ["Reply to", addressLine(email.replyTo)], ["To", addressLine(email.to)], ["Cc", addressLine(email.cc)], ["Date", longDate(email.receivedAt)]] as const).map(([label, value]) =>
								value ? (
									<View key={label} style={styles.detail}>
										<Text style={{ width: 64, color: theme.secondary, fontSize: 13 }}>{label}</Text>
										<Text selectable style={{ flex: 1, color: theme.text, fontSize: 13 }}>{value}</Text>
									</View>
								) : null,
							)}
						</View>
					)}
					{blocked && (
						<View style={[styles.notice, { backgroundColor: theme.muted }]}>
							<Text style={{ flex: 1, color: theme.secondary, fontSize: 13, lineHeight: 18 }}>Images are hidden so the sender can't tell you opened this.</Text>
							<Pressable accessibilityRole="button" hitSlop={12} onPress={() => setShowImages(true)}><Text style={{ color: theme.primary, fontWeight: "600" }}>Show images</Text></Pressable>
						</View>
					)}
					{document ? (
						<HtmlView document={document} onLink={(url) => openLink(url, onError)} />
					) : (
						<Text selectable style={[styles.text, { color: theme.text }]}>
							{text ? linkify(text).map((piece, index) => (piece.url ? <Text key={index} style={{ color: theme.primary, textDecorationLine: "underline" }} onPress={() => openLink(piece.url!, onError)}>{piece.text}</Text> : piece.text)) : "This email has no text."}
						</Text>
					)}
					{truncated && <Text style={{ padding: 16, color: theme.secondary }}>This email was cut short because it is very long.</Text>}
					{files.map((file) => (
						<View key={file.blobId} style={[styles.file, { borderColor: theme.border }]}>
							<Pressable accessibilityRole="button" accessibilityLabel={`Open ${file.name ?? "attachment"}`} onPress={() => withFile(file, openAttachment)} android_ripple={{ color: theme.border }} style={styles.fileMain}>
								{busy === file.blobId ? <ActivityIndicator color={theme.primary} /> : <Icon name={fileIcon(file.type)} size={24} color={theme.primary} />}
								<View style={{ flex: 1, minWidth: 0 }}>
									<Text numberOfLines={1} ellipsizeMode="middle" style={{ color: theme.text, fontSize: 14 }}>{file.name ?? "Attachment"}</Text>
									<Text style={{ color: theme.secondary, fontSize: 12 }}>{fileSize(file.size)}</Text>
								</View>
							</Pressable>
							<IconButton icon="share-variant-outline" label={`Share ${file.name ?? "attachment"}`} onPress={() => withFile(file, shareAttachment)} />
						</View>
					))}
					<View style={{ height: 12 }} />
				</>
			)}
		</View>
	);
}

type Props = {
	session: Session;
	threadId: string;
	/** The row that was tapped; absent when a notification opened the conversation. */
	row: EmailRow | null;
	remoteImages: boolean;
	onBack: () => void;
	onMove: (row: Pick<EmailRow, "threadId" | "mailboxIds">, target: Target) => void;
	onMarkUnread: (emailId: string) => void;
	onStar: (email: EmailRow) => void;
	onRead: (threadId: string) => void;
	onSignedOut: () => void;
	onError: (text: string) => void;
};

export function Conversation({ session, threadId, row, remoteImages, onBack, onMove, onMarkUnread, onStar, onRead, onSignedOut, onError }: Props) {
	const theme = useTheme();
	const insets = useSafeAreaInsets();
	const [emails, setEmails] = useState<EmailFull[] | null>(null);
	const [failure, setFailure] = useState<string | null>(null);
	const [open, setOpen] = useState<Record<string, boolean>>({});
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		let live = true;
		const show = (all: EmailFull[]) => {
			const place = row ? roleOf(locationOf(row)) : null;
			const visible = all.filter((item) => {
				const role = roleOf(locationOf(item));
				return role === place || (role !== "trash" && role !== "drafts" && role !== "junk");
			});
			if (!live || !visible.length) return visible;
			setEmails(visible);
			// The newest message and anything unread start open; later loads keep what the reader chose.
			setOpen((current) => ({ ...Object.fromEntries(visible.map((item, index) => [item.id, index === visible.length - 1 || item.id === row?.id || isUnread(item)])), ...current }));
			return visible;
		};
		void (async () => {
			setFailure(null);
			const saved = await readThread(threadId);
			if (saved) show(saved);
			try {
				const fresh = await fetchThread(session, threadId);
				const visible = show(fresh);
				if (!visible.length) return live && setFailure("This conversation is no longer here.");
				if (visible.some(isUnread)) {
					// A read-only mailbox refuses this, which should not get in the way of reading.
					await markThreads(session, [threadId], true).then(() => live && onRead(threadId), () => undefined);
				}
				await writeThread(threadId, fresh.map((item) => ({ ...item, keywords: { ...item.keywords, $seen: true } })));
			} catch (error) {
				if (!live) return;
				if (isSignedOut(error)) return onSignedOut();
				if (!saved) setFailure(error instanceof Error ? error.message : "The conversation could not be loaded.");
			}
		})();
		return () => {
			live = false;
		};
		// Reloads for another conversation or a retry, not when a callback changes identity.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [threadId, attempt]);

	const newest = emails?.[emails.length - 1];
	const inInbox = emails?.filter((item) => ["inbox", "folder"].includes(roleOf(locationOf(item)) ?? "")).at(-1);
	const subject = row ?? inInbox ?? newest;
	const role = subject ? roleOf(locationOf(subject)) : null;
	const starTarget = emails?.find((item) => item.id === row?.id) ?? newest;

	return (
		<View style={{ flex: 1, backgroundColor: theme.background }}>
			<View style={[styles.toolbar, { paddingTop: insets.top + 4 }]}>
				<IconButton icon="arrow-left" label="Back" color={theme.text} onPress={onBack} />
				<View style={{ flex: 1 }} />
				{subject && (
					<>
						{(role === "inbox" || role === "folder") && <IconButton icon="archive-outline" label="Archive" onPress={() => onMove(subject, "archive")} />}
						{(role === "archive" || role === "trash" || role === "junk") && <IconButton icon="inbox-arrow-down-outline" label="Move to inbox" onPress={() => onMove(subject, "inbox")} />}
						{(role === "inbox" || role === "folder") && <IconButton icon="alert-octagon-outline" label="Mark as spam" onPress={() => onMove(subject, "junk")} />}
						{role !== "trash" && <IconButton icon="trash-can-outline" label="Move to trash" onPress={() => onMove(subject, "trash")} />}
						{role !== "sent" && role !== "drafts" && <IconButton icon="email-outline" label="Mark as unread" onPress={() => onMarkUnread(subject.id)} />}
					</>
				)}
			</View>
			{!emails ? (
				<View style={styles.center}>
					{failure ? (
						<>
							<Text style={{ color: theme.text, fontSize: 15, textAlign: "center" }}>{failure}</Text>
							<Button kind="plain" label="Try again" onPress={() => setAttempt(attempt + 1)} />
						</>
					) : (
						<ActivityIndicator size="large" color={theme.primary} />
					)}
				</View>
			) : (
				<ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 72 }}>
					<View style={styles.subject}>
						<Text accessibilityRole="header" selectable style={[styles.subjectText, { color: theme.text }]}>{newest?.subject || "(no subject)"}</Text>
						{starTarget && (
							<IconButton
								icon={isStarred(starTarget) ? "star" : "star-outline"}
								label={isStarred(starTarget) ? "Remove star" : "Add star"}
								color={isStarred(starTarget) ? theme.star : undefined}
								onPress={() => {
									onStar(starTarget);
									setEmails(emails.map((item) => (item.id === starTarget.id ? { ...item, keywords: { ...item.keywords, $flagged: !isStarred(item) } } : item)));
								}}
							/>
						)}
					</View>
					{emails.map((email) => (
						<Message key={email.id} email={email} session={session} open={!!open[email.id]} onToggle={() => setOpen({ ...open, [email.id]: !open[email.id] })} remoteImages={remoteImages} onError={onError} />
					))}
				</ScrollView>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	toolbar: { flexDirection: "row", paddingHorizontal: 4, paddingBottom: 4 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
	subject: { flexDirection: "row", alignItems: "flex-start", paddingLeft: 20, paddingRight: 4, paddingBottom: 12 },
	subjectText: { flex: 1, fontSize: 22, lineHeight: 30, paddingVertical: 8 },
	message: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 6 },
	head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
	line: { flexDirection: "row", alignItems: "center", gap: 6 },
	sender: { flex: 1, fontSize: 15 },
	to: { flexDirection: "row", alignItems: "center" },
	details: { marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 8, gap: 6 },
	detail: { flexDirection: "row" },
	notice: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
	text: { fontSize: 15, lineHeight: 23, paddingHorizontal: 16, paddingBottom: 8 },
	file: { flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginTop: 8, borderWidth: 1, borderRadius: 8, overflow: "hidden" },
	fileMain: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
});
