import { useState } from "react";
import { WebView } from "react-native-webview";
import { PAGE_SCRIPT } from "../lib/html";

/** One message's HTML, sized to its content. Taps on links are handed to `onLink`; nothing else can navigate. */
export function HtmlView({ document, onLink }: { document: string; onLink: (url: string) => void }) {
	const [height, setHeight] = useState(80);
	return (
		<WebView
			source={{ html: document, baseUrl: "about:blank" }}
			originWhitelist={["*"]}
			// JavaScript is on for the app's own script only; the page's policy blocks the message's.
			injectedJavaScript={PAGE_SCRIPT}
			onMessage={(event) => {
				const message = JSON.parse(event.nativeEvent.data) as { height?: number; link?: string };
				if (message.height) setHeight(message.height);
				if (message.link) onLink(message.link);
			}}
			onShouldStartLoadWithRequest={(request) => request.url === "about:blank"}
			setSupportMultipleWindows={false}
			allowFileAccess={false}
			domStorageEnabled={false}
			thirdPartyCookiesEnabled={false}
			incognito
			textZoom={100}
			scrollEnabled={false}
			overScrollMode="never"
			// Slightly transparent: works around Android dropping very tall web views.
			style={{ height, opacity: 0.99, backgroundColor: "#fff" }}
		/>
	);
}
