import { useColorScheme } from "react-native";

// Mailflare's own web colours (src/app/globals.css), light and dark.
const light = {
	dark: false,
	background: "#f6f8fc",
	surface: "#ffffff",
	muted: "#eef3fb",
	selected: "#d3e3fd",
	border: "#dadce0",
	text: "#202124",
	secondary: "#5f6368",
	primary: "#0b57d0",
	onPrimary: "#ffffff",
	star: "#e37400",
	danger: "#b3261e",
	snack: "#303134",
	snackText: "#ffffff",
	snackAction: "#a8c7fa",
};
const dark: typeof light = {
	dark: true,
	background: "#202124",
	surface: "#28292c",
	muted: "#303134",
	selected: "#004a77",
	border: "#3c4043",
	text: "#e8eaed",
	secondary: "#9aa0a6",
	primary: "#8ab4f8",
	onPrimary: "#202124",
	star: "#fdd663",
	danger: "#f2b8b5",
	snack: "#e8eaed",
	snackText: "#202124",
	snackAction: "#0b57d0",
};
export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

const avatarHues = ["#0b57d0", "#146c2e", "#8e4585", "#a50e0e", "#7a4f01", "#00639b", "#5b5b9f", "#00695c"];
export const avatarColor = (seed: string) => avatarHues[[...seed].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % avatarHues.length];
