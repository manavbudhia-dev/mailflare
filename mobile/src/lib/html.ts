/**
 * Email HTML is hostile input. The page it is shown in may not run scripts,
 * load frames, submit forms or fetch anything but images, and images only once
 * the reader allows them. This policy comes first in the document, so markup
 * inside the message can only tighten it.
 */
export function buildDocument(html: string, options: { remoteImages: boolean; inlineImages: Record<string, string> }): string {
	const images = options.remoteImages ? "img-src data: https: http:" : "img-src data:";
	const policy = `default-src 'none'; script-src 'none'; ${images}; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'`;
	// The policy cannot stop a timed redirect or an early connection to a sender's
	// server, so the markup for both is disarmed.
	const inert = html.replace(/http-equiv/gi, "data-off").replace(/<link\b/gi, "<x-link");
	const body = inert.replace(/cid:([^"'\s)>]+)/gi, (whole, cid: string) => {
		let key = cid;
		try {
			key = decodeURIComponent(cid);
		} catch {
			// Keep the raw id when it is not valid percent-encoding.
		}
		return options.inlineImages[key] ?? options.inlineImages[cid] ?? whole;
	});
	return `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><style>
html,body{margin:0;padding:0;background:#fff;color:#202124}
body{padding:12px;font:15px/1.5 Roboto,system-ui,sans-serif;overflow-wrap:anywhere;box-sizing:border-box}
img{max-width:100%!important;height:auto}
a{color:#0b57d0}
pre{white-space:pre-wrap}
blockquote{margin:8px 0;padding-left:12px;border-left:2px solid #dadce0;color:#5f6368}
</style></head><body>${body}</body></html>`;
}

export const hasRemoteImages = (html: string) => /(?:src|srcset|background)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i.test(html);

/** Links the reader may open. Anything else (javascript:, file:, intent:) is ignored. */
export const isSafeLink = (url: string) => /^(https?|mailto|tel):/i.test(url);

/**
 * Runs in the page by the app itself, which the policy above does not affect.
 * It reports the height, shrinks fixed-width newsletters to the screen, and
 * hands taps on links to the app, so nothing in a message can navigate.
 */
export const PAGE_SCRIPT = `(function(){
var send=function(m){var s=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else window.parent.postMessage(s,'*')};
var body=document.body,last=0;
var fit=function(){
body.style.zoom=1;
var wide=document.documentElement.scrollWidth,room=window.innerWidth;
if(wide>room+4)body.style.zoom=Math.max(room/wide,0.4);
var h=Math.ceil(body.getBoundingClientRect().height);
if(Math.abs(h-last)>1){last=h;send({height:h})}
};
document.addEventListener('click',function(e){
var a=e.target&&e.target.closest&&e.target.closest('a[href],area[href]');
if(!a)return;e.preventDefault();if(e.isTrusted)send({link:a.href});
},true);
document.addEventListener('submit',function(e){e.preventDefault()},true);
fit();window.addEventListener('load',fit);window.addEventListener('resize',fit);
Array.prototype.forEach.call(document.images,function(i){if(!i.complete){i.addEventListener('load',fit);i.addEventListener('error',fit)}});
setTimeout(fit,300);setTimeout(fit,1500);
})();true;`;
