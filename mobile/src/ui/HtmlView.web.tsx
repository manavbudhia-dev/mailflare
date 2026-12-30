// Browser stand-in, used only by the UI tests.
import { createElement, useRef, useState } from "react";
import { PAGE_SCRIPT } from "../lib/html";

export function HtmlView({ document: html, onLink }: { document: string; onLink: (url: string) => void }) {
	const frame = useRef<HTMLIFrameElement>(null);
	const [height, setHeight] = useState(80);
	const run = () => {
		const inner = frame.current?.contentWindow as any;
		if (!inner) return;
		inner.ReactNativeWebView = {
			postMessage: (raw: string) => {
				const message = JSON.parse(raw);
				if (message.height) setHeight(message.height);
				if (message.link) onLink(message.link);
			},
		};
		// Evaluated by the host, as the Android WebView does with injectedJavaScript.
		new Function("window", "document", "setTimeout", PAGE_SCRIPT)(inner, inner.document, setTimeout);
	};
	return createElement("iframe", { ref: frame, srcDoc: html, sandbox: "allow-same-origin", onLoad: run, title: "Message", style: { border: 0, width: "100%", height, background: "#fff" } });
}
