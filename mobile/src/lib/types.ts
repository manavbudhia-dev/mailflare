export type Session = { baseUrl: string; key: string; accountId: string; email: string };

export type Address = { name: string | null; email: string };

export type Role = "inbox" | "sent" | "drafts" | "archive" | "junk" | "trash";

export type Mailbox = {
	id: string;
	name: string;
	parentId: string | null;
	role: Role | null;
	sortOrder: number;
	totalEmails: number;
	unreadEmails: number;
	myRights: { mayRemoveItems: boolean; maySetSeen: boolean };
};

export type EmailRow = {
	id: string;
	threadId: string;
	mailboxIds: Record<string, boolean>;
	keywords: Record<string, boolean>;
	from: Address[] | null;
	to: Address[] | null;
	subject: string | null;
	receivedAt: string;
	preview: string;
	hasAttachment: boolean;
};

export type Attachment = { blobId: string; name: string | null; type: string; size: number; cid: string | null; disposition: string | null };

export type EmailFull = EmailRow & {
	cc: Address[] | null;
	replyTo: Address[] | null;
	bodyValues: Record<string, { value: string; isTruncated: boolean }>;
	textBody: { partId: string; type: string }[];
	htmlBody: { partId: string; type: string }[];
	attachments: Attachment[];
};

/** What the list is showing. */
export type View =
	| { kind: "all-inboxes" }
	| { kind: "mailbox"; id: string }
	| { kind: "starred"; accountMailboxId: string };
