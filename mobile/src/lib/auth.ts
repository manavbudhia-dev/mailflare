import * as Device from "expo-device";
import { Platform } from "react-native";
import { ApiError, fetchAccountId, request } from "./jmap";
import type { Session } from "./types";

/** `mail.example.com` → `https://mail.example.com`. Passwords only ever travel over HTTPS. */
export function normalizeServerUrl(input: string): string {
	const typed = input.trim().replace(/\/+$/, "");
	if (!typed) throw new ApiError("Enter your Mailflare address.", 0);
	const match = (/^https?:\/\//i.test(typed) ? typed : `https://${typed}`).match(/^(https?):\/\/([^/?#\s@]+)/i);
	if (!match) throw new ApiError("That doesn't look like a web address.", 0);
	const [, scheme, host] = match;
	const local = Platform.OS === "web" && /^localhost(:\d+)?$/i.test(host);
	if (scheme.toLowerCase() === "http" && !local) throw new ApiError("The address must start with https:// so your password stays private.", 0);
	return `${scheme.toLowerCase()}://${host.toLowerCase()}`;
}

function deviceName(): string {
	const name = [Device.manufacturer, Device.modelName].filter(Boolean).join(" ");
	return `${name || "Android phone"} (Mailflare app)`.slice(0, 100);
}

export type SignInResult = { session: Session } | { challengeToken: string };

async function deviceSignIn(baseUrl: string, body: Record<string, string>): Promise<SignInResult> {
	const response = await request(`${baseUrl}/api/auth/device`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ ...body, deviceName: deviceName() }),
	});
	const result = await response.json().catch(() => null);
	if (!result || response.status === 404) {
		throw new ApiError("No Mailflare server with app sign-in was found there. Check the address, or update Mailflare.", 404);
	}
	if (result.error === "Invalid credentials") throw new ApiError("Wrong email or password.", 401);
	if (!response.ok) throw new ApiError(result.error ?? "Sign-in failed.", response.status);
	if (result.mfaRequired) return { challengeToken: result.challengeToken };
	if (!result.key) throw new ApiError("Sign-in failed.", 500);
	const account = await fetchAccountId(baseUrl, result.key);
	return { session: { baseUrl, key: result.key, ...account } };
}

export const signInWithPassword = (baseUrl: string, email: string, password: string) =>
	deviceSignIn(baseUrl, { email: email.trim(), password });

export const signInWithCode = (baseUrl: string, challengeToken: string, code: string) =>
	deviceSignIn(baseUrl, { challengeToken, code: code.replace(/\s+/g, "") });

export async function signInWithAppPassword(baseUrl: string, key: string): Promise<SignInResult> {
	return { session: { baseUrl, key: key.trim(), ...(await fetchAccountId(baseUrl, key.trim())) } };
}

/** Revokes this phone's key. App passwords answer 401 here and stay valid until removed on the web. */
export async function revoke(session: Session): Promise<void> {
	await request(`${session.baseUrl}/api/auth/device`, { method: "DELETE", headers: { Authorization: `Bearer ${session.key}` } }, 8_000).catch(() => undefined);
}
