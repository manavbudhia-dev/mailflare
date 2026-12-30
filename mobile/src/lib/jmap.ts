import type { EmailFull, EmailRow, Mailbox, Session, View } from "./types";

const USING = ["urn:ietf:params:jmap:core", "urn:ietf:params:jmap:mail"];
const ROW_PROPERTIES = ["id", "threadId", "mailboxIds", "keywords", "from", "to", "subject", "receivedAt", "preview", "hasAttachment"];
const FULL_PROPERTIES = [...ROW_PROPERTIES, "cc", "replyTo", "bodyValues", "textBody", "htmlBody", "attachments"];
/** Mailflare refuses more than this many changes in one Email/set. */
const MAX_SET = 100;
export const PAGE_SIZE = 30;

export class ApiError extends Error {
	constructor(message: string, readonly status: number) {
		super(message);
	}
}

export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

type Call = [method: string, args: Record<string, unknown>, id: string];

export async function request(url: string, init: RequestInit, timeoutMs = 25_000): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(url, { ...init, signal: controller.signal });
	} catch {
		throw new ApiError("Can't reach the server. Check your connection.", 0);
	} finally {
		clearTimeout(timer);
	}
}

async function call(session: Session, calls: Call[]): Promise<Record<string, any>> {
	// The server URL the user typed is used rather than the session's apiUrl:
	// a server with a stale APP_URL would otherwise send the app elsewhere.
	const response = await request(`${session.baseUrl}/jmap/api`, {
		method: "POST",
		headers: { Authorization: `Bearer ${session.key}`, "Content-Type": "application/json" },
		body: JSON.stringify({
			using: USING,
			methodCalls: calls.map(([method, args, id]) => [method, { accountId: session.accountId, ...args }, id]),
		}),
	});
	if (response.status === 401) throw new ApiError("This device was signed out.", 401);
	if (!response.ok) throw new ApiError(`The server answered with an error (${response.status}).`, response.status);
	const body = (await response.json()) as { methodResponses: [string, any, string][] };
	const results: Record<string, any> = {};
	for (const [name, result, id] of body.methodResponses) {
		// Mailflare reports some method errors as a normal response with a `type`.
		const type = name === "error" || (typeof result?.type === "string" && !result.accountId) ? result.type : null;
		if (type && type !== "cannotCalculateChanges") throw new ApiError(result.description ?? `Request failed: ${type}`, 422);
		results[id] = type ? { failed: type } : result;
	}
	return results;
}

export async function fetchAccountId(baseUrl: string, key: string): Promise<{ accountId: string; email: string }> {
	const response = await request(`${baseUrl}/jmap/session`, { headers: { Authorization: `Bearer ${key}` } });
	if (response.status === 401) throw new ApiError("That app password was not accepted.", 401);
	if (response.status === 403) throw new ApiError("That key can't read mail. Create an app password instead.", 403);
	if (!response.ok) throw new ApiError(`The server answered with an error (${response.status}).`, response.status);
	const session = (await response.json().catch(() => null)) as { accounts?: Record<string, { name: string }>; username?: string } | null;
	const accountId = Object.keys(session?.accounts ?? {})[0];
	if (!accountId) throw new ApiError("This address is not a Mailflare server.", 404);
	return { accountId, email: session?.username ?? session!.accounts![accountId].name };
}

export async function fetchMailboxes(session: Session): Promise<Mailbox[]> {
	const { m } = await call(session, [["Mailbox/get", { ids: null }, "m"]]);
	return (m.list as Mailbox[]).sort((a, b) => a.sortOrder - b.sortOrder);
}

function refsFor(mailboxes: Mailbox[], accountMailboxId: string, roles: string[]) {
	return mailboxes.filter((box) => box.parentId === accountMailboxId && box.role && roles.includes(box.role)).map((box) => box.id);
}

export function filterFor(view: View, search: string, mailboxes: Mailbox[]): Record<string, unknown> {
	const term = search.trim();
	if (view.kind === "all-inboxes") {
		if (term) return { text: term, inMailboxOtherThan: mailboxes.filter((box) => box.role === "trash" || box.role === "junk").map((box) => box.id) };
		return { operator: "OR", conditions: mailboxes.filter((box) => box.role === "inbox").map((box) => ({ inMailbox: box.id })) };
	}
	if (view.kind === "starred") {
		const base = { inMailbox: view.accountMailboxId, inMailboxOtherThan: refsFor(mailboxes, view.accountMailboxId, ["trash", "junk"]) };
		return { ...base, hasKeyword: "$flagged", ...(term ? { text: term } : {}) };
	}
	const box = mailboxes.find((item) => item.id === view.id);
	// Searching from the inbox covers the whole mailbox; from any other folder, that folder.
	if (term && box?.role === "inbox" && box.parentId) {
		return { text: term, inMailbox: box.parentId, inMailboxOtherThan: refsFor(mailboxes, box.parentId, ["trash", "junk"]) };
	}
	return { inMailbox: view.id, ...(term ? { text: term } : {}) };
}

export async function fetchPage(session: Session, filter: Record<string, unknown>, position: number, limit = PAGE_SIZE) {
	const { q, g } = await call(session, [
		["Email/query", { filter, sort: [{ property: "receivedAt", isAscending: false }], collapseThreads: true, position, limit }, "q"],
		["Email/get", { "#ids": { resultOf: "q", name: "Email/query", path: "/ids" }, properties: ROW_PROPERTIES }, "g"],
	]);
	const byId = new Map((g.list as EmailRow[]).map((row) => [row.id, row]));
	const rows = (q.ids as string[]).map((id) => byId.get(id)).filter((row): row is EmailRow => !!row);
	return { rows, hasMore: q.ids.length === limit, state: g.state as string };
}

export async function fetchThread(session: Session, threadId: string): Promise<EmailFull[]> {
	const { g } = await call(session, [
		["Thread/get", { ids: [threadId] }, "t"],
		["Email/get", { "#ids": { resultOf: "t", name: "Thread/get", path: "/list/*/emailIds" }, properties: FULL_PROPERTIES, fetchAllBodyValues: true }, "g"],
	]);
	return (g.list as EmailFull[]).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
}

/** Every message of these conversations, so an action on a row covers all of it. */
export async function fetchThreadRows(session: Session, threadIds: string[]): Promise<EmailRow[]> {
	const { g } = await call(session, [
		["Thread/get", { ids: threadIds }, "t"],
		["Email/get", { "#ids": { resultOf: "t", name: "Thread/get", path: "/list/*/emailIds" }, properties: ["id", "threadId", "mailboxIds", "keywords", "from"] }, "g"],
	]);
	return g.list as EmailRow[];
}

export async function updateEmails(session: Session, update: Record<string, Record<string, unknown>>): Promise<void> {
	const entries = Object.entries(update);
	for (let offset = 0; offset < entries.length; offset += MAX_SET) {
		const { s } = await call(session, [["Email/set", { update: Object.fromEntries(entries.slice(offset, offset + MAX_SET)) }, "s"]]);
		const failed = Object.values((s.notUpdated ?? {}) as Record<string, { type: string; description?: string }>)[0];
		if (failed) throw new ApiError(failed.type === "forbidden" ? "You have read-only access to this mailbox." : failed.description ?? "The change was not saved.", 422);
	}
}

/** New message ids since `state`; null when the server can no longer tell. */
export async function fetchChanges(session: Session, state: string): Promise<{ created: string[]; changed: boolean; state: string } | null> {
	const created: string[] = [];
	let changed = false;
	let since = state;
	for (let round = 0; round < 10; round += 1) {
		const { c } = await call(session, [["Email/changes", { sinceState: since, maxChanges: 500 }, "c"]]);
		if (c.failed) return null;
		created.push(...c.created);
		changed ||= c.created.length + c.updated.length + c.destroyed.length > 0;
		since = c.newState;
		if (!c.hasMoreChanges) break;
	}
	return { created, changed, state: since };
}

export async function fetchState(session: Session): Promise<string> {
	const { g } = await call(session, [["Email/get", { ids: [], properties: ["id"] }, "g"]]);
	return g.state as string;
}

export async function fetchRows(session: Session, ids: string[]): Promise<EmailRow[]> {
	if (!ids.length) return [];
	const { g } = await call(session, [["Email/get", { ids: ids.slice(0, 200), properties: ROW_PROPERTIES }, "g"]]);
	return g.list as EmailRow[];
}

export function blobUrl(session: Session, blobId: string, name: string, type: string): string {
	const part = encodeURIComponent;
	return `${session.baseUrl}/jmap/download/${part(session.accountId)}/${part(blobId)}/${part(name)}?type=${part(type)}`;
}
