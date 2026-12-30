import { isUnread, locationOf } from "./format";
import { ApiError, fetchThreadRows, updateEmails } from "./jmap";
import type { EmailRow, Role, Session } from "./types";

const accountOf = (location: string) => location.split("~")[0];
export const roleOf = (location: string): Role | "folder" | null => {
	const [, kind] = location.split("~");
	return kind === "f" ? "folder" : ((kind as Role) ?? null);
};

export type Target = "archive" | "trash" | "inbox" | "junk";
export type Undo = () => Promise<void>;

const patchAll = (ids: string[], patch: Record<string, unknown>) => Object.fromEntries(ids.map((id) => [id, patch]));

/**
 * Moves conversations. Only the messages sitting where the row was shown move:
 * archiving from the inbox leaves your own replies in Sent, as the web app does.
 */
export async function moveThreads(session: Session, rows: Pick<EmailRow, "threadId" | "mailboxIds">[], target: Target): Promise<Undo> {
	const shownAt = new Map(rows.map((row) => [row.threadId, locationOf(row)]));
	const members = (await fetchThreadRows(session, [...shownAt.keys()])).filter((row) => locationOf(row) === shownAt.get(row.threadId));
	const previous = Object.fromEntries(members.map((row) => [row.id, { mailboxIds: row.mailboxIds }]));

	// Trash can hold the user's own sent mail, which belongs back in Sent. The
	// server refuses that for received mail, and only then does it go to the inbox.
	const own = target === "inbox" ? members.filter((row) => row.from?.[0]?.email.toLowerCase() === session.email.toLowerCase()) : [];
	const move = (list: EmailRow[], role: Role) =>
		updateEmails(session, Object.fromEntries(list.map((row) => [row.id, { mailboxIds: { [`${accountOf(locationOf(row))}~${role}`]: true } }])));
	for (const row of own) {
		await move([row], "sent").catch((error) => {
			if (!(error instanceof ApiError) || error.status !== 422) throw error;
			return move([row], "inbox");
		});
	}
	const rest = members.filter((row) => !own.includes(row));
	if (rest.length) await move(rest, target);
	return () => updateEmails(session, previous);
}

export async function markThreads(session: Session, threadIds: string[], read: boolean, newest?: string[]): Promise<void> {
	// Marking unread flags only the newest message, so one tap reads as one unread email.
	const ids = read ? (await fetchThreadRows(session, threadIds)).filter(isUnread).map((row) => row.id) : newest ?? [];
	if (ids.length) await updateEmails(session, patchAll(ids, { "keywords/$seen": read || null }));
}

export const setStar = (session: Session, id: string, starred: boolean) => updateEmails(session, { [id]: { "keywords/$flagged": starred || null } });

export const doneLabel = (target: Target, count: number) => {
	const what = count > 1 ? `${count} conversations ` : "";
	const verb = { archive: "archived", trash: "moved to Trash", inbox: "moved to Inbox", junk: "marked as spam" }[target];
	const text = `${what}${verb}`;
	return text[0].toUpperCase() + text.slice(1);
};
