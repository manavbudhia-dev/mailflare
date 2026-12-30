import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { ApiError, blobUrl } from "./jmap";
import type { Attachment, Session } from "./types";

const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "_").slice(-120) || "attachment";

async function download(session: Session, attachment: Attachment): Promise<File> {
	const name = safeName(attachment.name ?? "attachment");
	const folder = new Directory(Paths.cache, "attachments", safeName(attachment.blobId));
	folder.create({ intermediates: true, idempotent: true });
	const target = new File(folder, name);
	if (target.exists && target.size === attachment.size) return target;
	try {
		return await File.downloadFileAsync(blobUrl(session, attachment.blobId, name, attachment.type), target, {
			headers: { Authorization: `Bearer ${session.key}` },
			idempotent: true,
		});
	} catch {
		// A failed download can leave a partial file behind.
		if (target.exists) target.delete();
		throw new ApiError("The attachment could not be downloaded.", 0);
	}
}

/** Opens in the phone's own app for the type, or offers to share it when there is none. */
export async function openAttachment(session: Session, attachment: Attachment): Promise<void> {
	const file = await download(session, attachment);
	if (await file.canPreview({ mimeType: attachment.type }).catch(() => false)) return file.preview({ mimeType: attachment.type });
	await shareFile(file, attachment);
}

export async function shareAttachment(session: Session, attachment: Attachment): Promise<void> {
	await shareFile(await download(session, attachment), attachment);
}

const shareFile = (file: File, attachment: Attachment) => Sharing.shareAsync(file.uri, { mimeType: attachment.type, dialogTitle: attachment.name ?? undefined });

export async function attachmentDataUri(session: Session, attachment: Attachment): Promise<string> {
	return `data:${attachment.type};base64,${await (await download(session, attachment)).base64()}`;
}

export function clearFiles(): void {
	const folder = new Directory(Paths.cache, "attachments");
	if (folder.exists) folder.delete();
}
