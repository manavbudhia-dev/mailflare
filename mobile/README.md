# Mailflare for Android

Reads mail from any Mailflare server. It signs in through `/api/auth/device`, reads through JMAP and needs no server changes.

- All inboxes or one mailbox, folders, starred, search, conversations
- Archive, trash, spam, star, read and unread, with undo
- Attachments open in the phone's own apps
- Images from senders stay hidden until you ask for them
- Recent mail is saved for reading offline
- New mail notifications, checked about every 15 minutes

It does not send mail.

## Get the APK

Pushing a change under `mobile/` runs the **Android app** workflow, which publishes `mailflare.apk` to the `android-latest` release. A fork has to enable Actions once, on its Actions tab.

Builds are signed with Expo's public debug key until you add your own as the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Changing the key means uninstalling the app once.

## Work on it

```bash
cd mobile
npm install
npm run typecheck && npm test
npm run android   # needs Android Studio and a phone or emulator
```

The `.web.ts(x)` files are stand-ins that let the screens run in a browser for testing.

## Limits

Instant push is not possible yet: the server's native push only speaks Apple's protocol, so the app checks for mail itself.
