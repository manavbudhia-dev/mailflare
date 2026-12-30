// Browser stand-in, used only by the UI tests.
import { ApiError, blobUrl } from "./jmap";
import type { Attachment, Session } from "./types";

async function download(session: Session, attachment: Attachment): Promise<Blob> {
	const response = await fetch(blobUrl(session, attachment.blobId, attachment.name ?? "attachment", attachment.type), { headers: { Authorization: `Bearer ${session.key}` } });
	if (!response.ok) throw new ApiError("The attachment could not be downloaded.", response.status);
	return response.blob();
}

export async function openAttachment(session: Session, attachment: Attachment): Promise<void> {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(await download(session, attachment));
	link.download = attachment.name ?? "attachment";
	link.click();
}
export const shareAttachment = openAttachment;

export async function attachmentDataUri(session: Session, attachment: Attachment): Promise<string> {
	const blob = await download(session, attachment);
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}

export function clearFiles(): void {}
