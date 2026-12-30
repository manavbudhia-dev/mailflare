import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, View as Box } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { doneLabel, markThreads, moveThreads, setStar, type Target } from "../lib/actions";
import { isStarred, isUnread } from "../lib/format";
import { fetchChanges, fetchMailboxes, fetchPage, filterFor, isSignedOut, PAGE_SIZE } from "../lib/jmap";
import { clearDelivered, disableNotifications, enableNotifications, onNotificationTap } from "../lib/notifications";
import { readCache, saveSeenState, saveSettings, type Settings, writeCache } from "../lib/store";
import type { EmailRow, Mailbox, Session, View } from "../lib/types";
import { type Snack, Snackbar } from "../ui/parts";
import { Conversation } from "./Conversation";
import { Drawer } from "./Drawer";
import { MailList } from "./MailList";
import { SettingsScreen } from "./SettingsScreen";

const POLL_MS = 45_000;
/** Mailflare returns at most this many messages per request. */
const MAX_RELOAD = 200;

const viewKey = (view: View) => (view.kind === "mailbox" ? view.id : view.kind === "starred" ? `starred-${view.accountMailboxId}` : view.kind);
const accountOf = (view: View, mailboxes: Mailbox[]) => {
	if (view.kind === "starred") return view.accountMailboxId;
	if (view.kind === "mailbox") return mailboxes.find((box) => box.id === view.id)?.parentId ?? null;
	return mailboxes.find((box) => !box.parentId)?.id ?? null;
};
const startView = (mailboxes: Mailbox[]): View | null => {
	const inboxes = mailboxes.filter((box) => box.role === "inbox");
	return inboxes.length > 1 ? { kind: "all-inboxes" } : inboxes[0] ? { kind: "mailbox", id: inboxes[0].id } : null;
};

type Props = { session: Session; settings: Settings; onSettings: (settings: Settings) => void; onSignOut: () => void; onRevoked: () => void };

export function Mail({ session, settings, onSettings, onSignOut, onRevoked }: Props) {
	const insets = useSafeAreaInsets();
	const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
	const [view, setView] = useState<View | null>(null);
	const [search, setSearch] = useState("");
	const [rows, setRows] = useState<EmailRow[] | null>(null);
	const [hasMore, setHasMore] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [offline, setOffline] = useState(false);
	const [selected, setSelected] = useState<string[]>([]);
	const [drawer, setDrawer] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [reading, setReading] = useState<{ threadId: string; row: EmailRow | null } | null>(null);
	const [snack, setSnack] = useState<Snack | null>(null);
	/** Goes up with every new list request, so a slow answer for an old view is dropped. */
	const ticket = useRef(0);
	const serverState = useRef<string | null>(null);
	const loadingMore = useRef(false);
	const latest = useRef({ rows, view, search, mailboxes });
	latest.current = { rows, view, search, mailboxes };

	useEffect(() => {
		if (!snack) return;
		const timer = setTimeout(() => setSnack(null), snack.action ? 7000 : 4000);
		return () => clearTimeout(timer);
	}, [snack]);

	const fail = useCallback(
		(problem: unknown, quiet = false) => {
			if (isSignedOut(problem)) return onRevoked();
			const text = problem instanceof Error ? problem.message : "Something went wrong.";
			setError(text);
			if (!quiet) setSnack({ text });
		},
		[onRevoked],
	);

	const load = useCallback(
		async (target: View, term: string, options: { keepLength?: boolean; quiet?: boolean } = {}) => {
			const mine = ++ticket.current;
			const current = () => mine === ticket.current;
			try {
				const boxes = await fetchMailboxes(session);
				if (!current()) return;
				setMailboxes(boxes);
				void writeCache("mailboxes", boxes);
				// A folder deleted on the web leaves its view pointing at nothing.
				const exists = target.kind !== "mailbox" || boxes.some((box) => box.id === target.id);
				const shown = exists ? target : startView(boxes);
				if (!shown) return setRows([]);
				if (!exists) setView(shown);
				const limit = options.keepLength ? Math.min(Math.max(latest.current.rows?.length ?? 0, PAGE_SIZE), MAX_RELOAD) : PAGE_SIZE;
				const page = await fetchPage(session, filterFor(shown, term, boxes), 0, limit);
				if (!current()) return;
				setRows(page.rows);
				setHasMore(page.hasMore);
				setError(null);
				setOffline(false);
				serverState.current = page.state;
				// Everything up to here is on screen, so background checks need not announce it.
				void saveSeenState(page.state);
				if (!term) void writeCache(`list-${viewKey(shown)}`, page.rows.slice(0, PAGE_SIZE));
			} catch (problem) {
				if (!current()) return;
				setOffline(true);
				fail(problem, options.quiet || !latest.current.rows);
			}
		},
		[session, fail],
	);

	const show = useCallback(
		(target: View, term = "") => {
			// Set now, not on the next render: the saved list below can arrive first.
			latest.current = { ...latest.current, rows: null, view: target, search: term };
			setView(target);
			setSearch(term);
			setSelected([]);
			setDrawer(false);
			setRows(null);
			setHasMore(false);
			setError(null);
			if (!term) {
				// Saved mail fills the screen at once; the server's answer replaces it.
				const key = viewKey(target);
				void readCache<EmailRow[]>(`list-${key}`).then((saved) => {
					const now = latest.current;
					if (saved && now.view && viewKey(now.view) === key && !now.search) setRows((value) => value ?? saved);
				});
			}
			void load(target, term);
		},
		[load],
	);

	useEffect(() => {
		void (async () => {
			const saved = await readCache<Mailbox[]>("mailboxes");
			const first = saved && startView(saved);
			if (first) {
				setMailboxes(saved);
				return show(first);
			}
			try {
				const boxes = await fetchMailboxes(session);
				setMailboxes(boxes);
				const start = startView(boxes);
				if (start) show(start);
				else setRows([]);
			} catch (problem) {
				fail(problem, true);
			}
		})();
	}, [session, show, fail]);

	const refresh = useCallback(async () => {
		const { view: now, search: term } = latest.current;
		setError(null);
		setRefreshing(true);
		if (now) await load(now, term, { keepLength: true });
		else {
			try {
				const start = startView(await fetchMailboxes(session));
				if (start) show(start);
				else setRows([]);
			} catch (problem) {
				fail(problem, true);
			}
		}
		setRefreshing(false);
	}, [load, session, show, fail]);

	// While the app is open, ask for changes and reload only when there are some.
	useEffect(() => {
		let busy = false;
		const poll = async () => {
			const { view: now, search: term } = latest.current;
			if (busy || !now || !serverState.current || AppState.currentState !== "active") return;
			busy = true;
			try {
				const changes = await fetchChanges(session, serverState.current);
				if (!changes || changes.changed) await load(now, term, { keepLength: true, quiet: true });
				else {
					serverState.current = changes.state;
					setOffline(false);
				}
			} catch (problem) {
				if (isSignedOut(problem)) onRevoked();
				else setOffline(true);
			} finally {
				busy = false;
			}
		};
		const timer = setInterval(poll, POLL_MS);
		const subscription = AppState.addEventListener("change", (state) => {
			if (state !== "active") return;
			void clearDelivered();
			void poll();
		});
		return () => {
			clearInterval(timer);
			subscription.remove();
		};
	}, [session, load, onRevoked]);

	useEffect(() => onNotificationTap((threadId) => {
		setDrawer(false);
		setSettingsOpen(false);
		setReading({ threadId, row: null });
	}), []);

	const home = startView(mailboxes);
	useEffect(() => {
		const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
			if (drawer) setDrawer(false);
			else if (reading) setReading(null);
			else if (settingsOpen) setSettingsOpen(false);
			else if (selected.length) setSelected([]);
			else if (search && view) show(view);
			else if (view && home && viewKey(view) !== viewKey(home)) show(home);
			else return false;
			return true;
		});
		return () => subscription.remove();
	}, [drawer, reading, settingsOpen, selected, search, view, home, show]);

	const more = async () => {
		if (!view || !rows || !hasMore || loadingMore.current) return;
		loadingMore.current = true;
		const mine = ticket.current;
		try {
			const page = await fetchPage(session, filterFor(view, search, mailboxes), rows.length);
			if (mine !== ticket.current) return;
			// Mail arriving between pages shifts them, so a row can come twice.
			setRows((current) => {
				const seen = new Set((current ?? []).map((row) => row.threadId));
				return [...(current ?? []), ...page.rows.filter((row) => !seen.has(row.threadId))];
			});
			setHasMore(page.hasMore);
		} catch (problem) {
			if (mine !== ticket.current) return;
			setHasMore(false);
			fail(problem);
		} finally {
			loadingMore.current = false;
		}
	};

	const reload = () => (latest.current.view ? load(latest.current.view, latest.current.search, { keepLength: true, quiet: true }) : Promise.resolve());

	const move = async (targets: Pick<EmailRow, "threadId" | "mailboxIds">[], target: Target) => {
		const threads = new Set(targets.map((row) => row.threadId));
		const before = latest.current.rows;
		setSelected([]);
		setReading(null);
		setRows((current) => current?.filter((row) => !threads.has(row.threadId)) ?? null);
		try {
			const undo = await moveThreads(session, targets, target);
			setSnack({
				text: doneLabel(target, targets.length),
				action: {
					label: "Undo",
					run: () => {
						setSnack(null);
						undo().then(reload, fail);
					},
				},
			});
		} catch (problem) {
			// Offline, the reload below cannot bring the rows back.
			setRows(before);
			fail(problem);
		}
		await reload();
	};

	const patchRows = (match: (row: EmailRow) => boolean, keywords: Record<string, boolean>) =>
		setRows((current) => current?.map((row) => (match(row) ? { ...row, keywords: { ...row.keywords, ...keywords } } : row)) ?? null);

	const mark = async (targets: Pick<EmailRow, "id" | "threadId">[], read: boolean) => {
		const ids = targets.map((row) => row.id);
		const before = latest.current.rows;
		setSelected([]);
		patchRows((row) => ids.includes(row.id), { $seen: read });
		await markThreads(session, targets.map((row) => row.threadId), read, ids).catch((problem) => {
			setRows(before);
			fail(problem);
		});
		await reload();
	};

	const star = async (row: EmailRow) => {
		const next = !isStarred(row);
		patchRows((item) => item.id === row.id, { $flagged: next });
		await setStar(session, row.id, next).catch((problem) => {
			patchRows((item) => item.id === row.id, { $flagged: !next });
			fail(problem);
		});
	};

	const changeSettings = async (next: Settings) => {
		onSettings(next);
		await saveSettings(next);
		if (next.notifications === settings.notifications) return;
		if (!next.notifications) return disableNotifications();
		if (await enableNotifications().catch(() => false)) return;
		const off = { ...next, notifications: false };
		onSettings(off);
		await saveSettings(off);
		setSnack({ text: "Notifications are blocked. Allow them for Mailflare in Android settings." });
	};

	const title = useMemo(() => {
		if (!view || view.kind === "all-inboxes") return view ? "All inboxes" : "Inbox";
		if (view.kind === "starred") return "Starred";
		return mailboxes.find((box) => box.id === view.id)?.name ?? "Inbox";
	}, [view, mailboxes]);

	return (
		<Box style={{ flex: 1 }}>
			<Box style={{ flex: 1, display: reading || settingsOpen ? "none" : "flex" }}>
				<MailList
					key={view ? viewKey(view) : "start"}
					title={title}
					me={session.email}
					rows={rows}
					error={error}
					offline={offline}
					refreshing={refreshing}
					hasMore={hasMore}
					search={search}
					onSearch={(term) => view && term.trim() !== search && show(view, term.trim())}
					onMenu={() => setDrawer(true)}
					onRefresh={refresh}
					onMore={more}
					onOpen={(row) => setReading({ threadId: row.threadId, row })}
					onStar={star}
					selected={selected}
					onSelected={setSelected}
					onMove={move}
					onMark={mark}
				/>
			</Box>
			{settingsOpen && <SettingsScreen session={session} settings={settings} onChange={changeSettings} onBack={() => setSettingsOpen(false)} onSignOut={onSignOut} />}
			{reading && (
				<Conversation
					key={reading.threadId}
					session={session}
					threadId={reading.threadId}
					row={reading.row}
					remoteImages={settings.remoteImages}
					onBack={() => setReading(null)}
					onMove={(row, target) => move([row], target)}
					onMarkUnread={(id) => {
						setReading(null);
						void mark([{ id, threadId: reading.threadId }], false);
					}}
					onStar={star}
					onRead={(threadId) => {
						patchRows((row) => row.threadId === threadId && isUnread(row), { $seen: true });
						void reload();
					}}
					onSignedOut={onRevoked}
					onError={(text) => setSnack({ text })}
				/>
			)}
			{drawer && (
				<Drawer
					mailboxes={mailboxes}
					accountId={view ? accountOf(view, mailboxes) : null}
					view={view ?? { kind: "all-inboxes" }}
					onView={show}
					onSettings={() => {
						setDrawer(false);
						setSettingsOpen(true);
					}}
					onClose={() => setDrawer(false)}
				/>
			)}
			<Snackbar snack={snack} bottom={insets.bottom} />
		</Box>
	);
}
