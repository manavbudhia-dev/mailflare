import type { Address, EmailFull, EmailRow, Mailbox } from "./types";

export const displayName = (address: Address | undefined | null) => address?.name?.trim() || address?.email || "Unknown sender";

export const namesOf = (list: Address[] | null, me: string) =>
	(list ?? []).map((item) => (item.email.toLowerCase() === me.toLowerCase() ? "me" : displayName(item))).join(", ");

export function shortDate(iso: string, now = new Date()): string {
	const date = new Date(iso);
	if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
	if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
	return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export const longDate = (iso: string) =>
	new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export function fileSize(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** "Support <support@example.com>" → its two halves. */
export function mailboxLabel(box: Mailbox): { name: string; address: string } {
	const match = box.name.match(/^(.*) <([^<>]+)>$/);
	return match ? { name: match[1], address: match[2] } : { name: box.name, address: box.name };
}

export const isUnread = (row: Pick<EmailRow, "keywords">) => !row.keywords.$seen;
export const isStarred = (row: Pick<EmailRow, "keywords">) => !!row.keywords.$flagged;
export const locationOf = (row: Pick<EmailRow, "mailboxIds">) => Object.keys(row.mailboxIds)[0] ?? "";

export function bodyOf(email: EmailFull): { html: string | null; text: string; truncated: boolean } {
	const htmlPart = email.htmlBody.find((part) => part.type === "text/html");
	const textPart = email.textBody.find((part) => part.type === "text/plain");
	const html = htmlPart ? email.bodyValues[htmlPart.partId] : undefined;
	const text = textPart ? email.bodyValues[textPart.partId] : undefined;
	return { html: html?.value || null, text: text?.value ?? "", truncated: !!(html ?? text)?.isTruncated };
}

export type TextPiece = { text: string; url?: string };
/** Splits plain text into runs so web and email addresses can be tapped. */
export function linkify(text: string): TextPiece[] {
	const pattern = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi;
	const pieces: TextPiece[] = [];
	let last = 0;
	for (const match of text.matchAll(pattern)) {
		if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
		pieces.push({ text: match[0], url: match[1] ? match[0] : `mailto:${match[0]}` });
		last = match.index + match[0].length;
	}
	if (last < text.length) pieces.push({ text: text.slice(last) });
	return pieces;
}
