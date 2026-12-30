import { displayName, isUnread, locationOf } from "./format";
import { fetchChanges, fetchRows, fetchState } from "./jmap";
import { loadSeenState, saveSeenState } from "./store";
import type { EmailRow, Session } from "./types";

export type NewMailNotice = { title: string; body: string; threadId?: string };

/** Delivered mail only: the inbox or one of the user's folders, never sent, spam or trash. */
export const isDelivered = (row: EmailRow) => /~(inbox|f~.+)$/.test(locationOf(row)) && isUnread(row);

export function noticesFor(rows: EmailRow[]): NewMailNotice[] {
	const fresh = rows.filter(isDelivered).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
	if (fresh.length > 4) {
		const senders = [...new Set(fresh.map((row) => displayName(row.from?.[0])))];
		return [{ title: `${fresh.length} new emails`, body: senders.slice(0, 4).join(", ") }];
	}
	return fresh.map((row) => ({ title: displayName(row.from?.[0]), body: row.subject || row.preview || "(no subject)", threadId: row.threadId }));
}

/** What arrived since the last check. The first check only sets the starting point. */
export async function checkNewMail(session: Session): Promise<NewMailNotice[]> {
	const since = await loadSeenState();
	const changes = since ? await fetchChanges(session, since) : null;
	if (!changes) {
		await saveSeenState(await fetchState(session));
		return [];
	}
	const rows = await fetchRows(session, changes.created);
	await saveSeenState(changes.state);
	return noticesFor(rows);
}
