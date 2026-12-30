import assert from "node:assert/strict";
import { test } from "node:test";
import { linkify, mailboxLabel } from "../src/lib/format";
import { buildDocument, hasRemoteImages, isSafeLink } from "../src/lib/html";
import { filterFor } from "../src/lib/jmap";
import type { Mailbox } from "../src/lib/types";

const box = (id: string, role: string | null, parentId: string | null) => ({ id, role, parentId, name: id }) as unknown as Mailbox;
const boxes = [box("a", null, null), box("a~inbox", "inbox", "a"), box("a~trash", "trash", "a"), box("a~junk", "junk", "a"), box("b", null, null), box("b~inbox", "inbox", "b")];

test("the policy comes before anything in the message", () => {
	const page = buildDocument('<html><head><meta http-equiv="refresh" content="0;url=https://x.test"><link rel="preconnect" href="https://x.test"></head>', { remoteImages: false, inlineImages: {} });
	assert.ok(page.indexOf("Content-Security-Policy") < page.indexOf("x.test"));
	assert.equal(page.match(/http-equiv/g)?.length, 1);
	assert.ok(!/<link/i.test(page));
	assert.match(page, /img-src data:;/);
});

test("remote images are allowed only when asked", () => {
	assert.match(buildDocument("", { remoteImages: true, inlineImages: {} }), /img-src data: https: http:/);
	assert.ok(hasRemoteImages('<img src="https://x.test/a.png">'));
	assert.ok(hasRemoteImages("<div style=\"background:url('//x.test/a')\">"));
	assert.ok(!hasRemoteImages('<img src="cid:logo"><a href="https://x.test">x</a>'));
});

test("inline images are swapped in and unknown ones left alone", () => {
	const page = buildDocument('<img src="cid:a@b"><img src="cid:none">', { remoteImages: false, inlineImages: { "a@b": "data:image/png;base64,AA" } });
	assert.ok(page.includes('src="data:image/png;base64,AA"') && page.includes("cid:none"));
});

test("only ordinary links open", () => {
	assert.ok(isSafeLink("https://x.test") && isSafeLink("mailto:a@b.c"));
	for (const bad of ["javascript:alert(1)", "intent://x#Intent;end", "file:///sdcard", "content://x"]) assert.ok(!isSafeLink(bad));
});

test("links in plain text keep trailing punctuation out", () => {
	assert.deepEqual(linkify("See https://x.test/a?b=1. Or me@x.test!").filter((piece) => piece.url).map((piece) => piece.url), ["https://x.test/a?b=1", "mailto:me@x.test"]);
	assert.equal(linkify("a https://x.test b").map((piece) => piece.text).join(""), "a https://x.test b");
});

test("mailbox names split into name and address", () => {
	assert.deepEqual(mailboxLabel({ name: "Support <s@x.test>" } as Mailbox), { name: "Support", address: "s@x.test" });
});

test("search from an inbox covers the mailbox but not trash or spam", () => {
	assert.deepEqual(filterFor({ kind: "mailbox", id: "a~inbox" }, " hi ", boxes), { text: "hi", inMailbox: "a", inMailboxOtherThan: ["a~trash", "a~junk"] });
	assert.deepEqual(filterFor({ kind: "all-inboxes" }, "", boxes), { operator: "OR", conditions: [{ inMailbox: "a~inbox" }, { inMailbox: "b~inbox" }] });
});
