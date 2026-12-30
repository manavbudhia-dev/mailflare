import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { EmailFull, Session } from "./types";

const SESSION_KEY = "session";
const CACHE = "cache:";
const THREAD_INDEX = "cache:threads";
const MAX_THREADS = 40;
/** Android's AsyncStorage fails on rows near 2 MB, and the whole store is capped at 6 MB. */
const MAX_THREAD_CHARS = 120_000;

// SecureStore has no web implementation; the web build only exists for UI tests.
const secure =
	Platform.OS === "web"
		? { get: async (key: string) => sessionStorage.getItem(key), set: async (key: string, value: string) => sessionStorage.setItem(key, value), remove: async (key: string) => sessionStorage.removeItem(key) }
		: { get: SecureStore.getItemAsync, set: (key: string, value: string) => SecureStore.setItemAsync(key, value), remove: SecureStore.deleteItemAsync };

export async function loadSession(): Promise<Session | null> {
	try {
		const raw = await secure.get(SESSION_KEY);
		return raw ? (JSON.parse(raw) as Session) : null;
	} catch {
		return null;
	}
}
export const saveSession = (session: Session) => secure.set(SESSION_KEY, JSON.stringify(session));

export async function clearSession(): Promise<void> {
	await secure.remove(SESSION_KEY);
	const keys = (await AsyncStorage.getAllKeys()).filter((key) => key !== "server");
	await AsyncStorage.multiRemove(keys);
}

async function read<T>(key: string): Promise<T | null> {
	try {
		const raw = await AsyncStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}
async function write(key: string, value: unknown): Promise<void> {
	// A full store must never break reading mail, so cache failures are dropped.
	await AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
}

export const readCache = <T>(key: string) => read<T>(CACHE + key);
export const writeCache = (key: string, value: unknown) => write(CACHE + key, value);

export const readThread = (threadId: string) => read<EmailFull[]>(`${CACHE}thread:${threadId}`);
export async function writeThread(threadId: string, emails: EmailFull[]): Promise<void> {
	const raw = JSON.stringify(emails);
	if (raw.length > MAX_THREAD_CHARS) return;
	const index = [threadId, ...((await read<string[]>(THREAD_INDEX)) ?? []).filter((id) => id !== threadId)];
	await AsyncStorage.setItem(`${CACHE}thread:${threadId}`, raw).catch(() => undefined);
	await write(THREAD_INDEX, index.slice(0, MAX_THREADS));
	await AsyncStorage.multiRemove(index.slice(MAX_THREADS).map((id) => `${CACHE}thread:${id}`)).catch(() => undefined);
}

export type Settings = { notifications: boolean; remoteImages: boolean };
export const defaultSettings: Settings = { notifications: false, remoteImages: false };
export const loadSettings = async (): Promise<Settings> => ({ ...defaultSettings, ...(await read<Partial<Settings>>("settings")) });
export const saveSettings = (settings: Settings) => write("settings", settings);

export const loadServer = async () => (await read<string>("server")) ?? "";
export const saveServer = (server: string) => write("server", server);

/** The change-log position up to which the user has already seen or been told about mail. */
export const loadSeenState = () => read<string>("seen-state");
export const saveSeenState = (state: string) => write("seen-state", state);
