# Release notes

<!--
Users read this file in the app (What's new) and on the GitHub release.
Write in ASD-STE100 Simplified Technical English:
- One topic in each sentence. Max 20 words in a sentence.
- Active voice. Simple present tense when possible ("The app keeps", not "is being kept").
- Use common words with one meaning. Do not use internal names (Yjs, PGlite, payload, sync pull).
- Tell the user what they can do or what changed for them, not how the code changed.

A PR with a change that users can see adds one file in release-notes/ (see its
README), with bullets under ### New, ### Changed or ### Fixed. It does not edit
this file, so two open PRs never conflict here.
Manual Release puts those files under the new version and stops if there are none.
-->

## Unreleased

## 2.75.3 (2026-12-21)

### New

- Journal MCP: the authoring guide has a new section, `writing`. It tells agents how to make a clear note: the structure, the correct block for each type of content, the tone, how to change a note safely, three note templates and the known traps.
- Claude Code: the `journal` and `journal-online` plugins have a new `journal-notes` skill. It gives the steps to write or change a note and tells the agent which guide sections to read.

### Fixed

- In Safari and in the desktop app, a tall mermaid flowchart stays in its block, and every label shows in its node.

## 2.75.2 (2026-12-21)

### Fixed

- In the desktop app, the Share dialog shows "Up to date" in full under "Update on feed".
- When you turned on private notes on another device, a new device now asks you to sign in again. Before, it offered to turn them on and showed no notes.

## 2.75.1 (2026-12-21)

### Fixed

- A diagram keeps its height when you scroll away from it and back. The text below it does not jump.

## 2.75.0 (2026-12-09)

### Changed

- The Share dialog has two parts: who can open the note, and your feed. You can now remove a note from your feed. When the feed post has no changes, "Update on feed" shows "Up to date".

### Fixed

- On the desktop app, Check for Updates… shows a message immediately. If the server does not answer, it stops after a short time and tells you.
- When an agent edits a note, the open app shows the change in a few seconds, not at the next sync. The note list shows the time of the agent's edit.

## 2.74.2 (2026-12-09)

### Changed

- The About window on macOS is compact again: icon, name and version, with a few small grey lines below. The website, what's new, privacy policy and source code links moved to the Help menu.

## 2.74.1 (2026-12-08)

### Changed

- On the desktop app, the About window shows what Journal is, the copyright and links to the website, the release notes and the source code. If your license key has an end date for updates, the window shows it.
- The private notes offer at the top of the note list is now one line. Select it to read more and to turn on private notes.

### Fixed

- On the desktop app, a `journal://` link opens only in the main window, not also in the quick capture window. The diagnostics log no longer shows "not allowed by ACL" errors for links and notifications.

## 2.74.0 (2026-12-08)

### New

- You can turn on private notes. Your notes are already encrypted on your Homebase. Private notes add a key that only your devices hold, so your server cannot open their text, titles or tags.
- To turn on private notes, select the banner at the top of the note list or go to Settings → Account. Each device must sign in again.
- After you turn on private notes, Journal moves your existing private notes to the private drive. Settings → Account shows the progress. If the move stops, it continues at the next sync.
- You can share a private note with people. They can read and edit it. They must also turn on private notes.
- Agent read access stops 30 days after you give it. To continue for 30 more days, select Renew in Settings → Agent access. When read access stops, or when you select Turn off, Journal deletes all copies of your notes from the agent notes drive.
- Select Revoke in Settings → Agent access to remove all agent grants and delete all copies. A link opens the Journal MCP app in the owner console, where you can remove it.
- Settings → Agent access shows the notes that agents read and when. The list has no note content.

### Changed

- If an agent login still has access to all your notes, the Journal MCP refuses it. Settings → Agent access shows a link to remove that access in the owner console. Then log in again.
- Homebase now keeps agents to the notes you grant. Journal copies those notes to a separate agent notes drive, and the Journal MCP can only use that drive and write to your feed. To continue to share notes with agents, open Settings → Agent access and select Allow.
- Agents can no longer make folders. An agent asks for access to a folder, and you approve or decline the request in Settings → Agent access.
- Journal makes an agent's share request when it is open, without a click. Journal refuses a request for a note that agents cannot edit.
- Agents cannot see or change a locked note or a note in a locked folder.
- The Journal MCP's feed permission covers your whole public channel: an agent can also change or delete the posts there. Settings → Agent access says so.

### Fixed

- A title or tag that you change just after you publish or share a note stays changed.

## 2.73.32 (2026-11-26)

### Changed

- A wide table no longer keeps its first column in view by default. To keep it in view, open the table menu and turn on "Pin first column".

## 2.73.31 (2026-11-26)

### Changed

- The Agents page opens on Online, the hosted server, by default. The page text is shorter.
- The tool cards on the Agents page list every input, including every search filter.

## 2.73.30 (2026-11-25)

### New

- You can connect AI apps to Journal online, without installing anything. Add `https://mcp.cloudx.run/journal` as a remote MCP server and sign in with your Homebase identity. This is a beta. It is free during the beta, with fair-use limits.
- The Agents page shows how to connect Claude Desktop, Claude Code, Cursor, Codex CLI and Hermes Agent. Each app has an Online option and a Local option. Cursor has an "Add to Cursor" button.

## 2.73.29 (2026-11-25)

### Changed

- In the Share dialog, the main button says Save when you have changes that are not saved. If you close the dialog with unsaved changes, it asks if you want to discard them.

### Fixed

- A note that someone shared with you does not close and open again a few seconds after you open it, so a dialog that you opened in it stays open.

## 2.73.28 (2026-11-24)

### Changed

- Journal does not ask all of your connections for shared notes every 10 minutes. It gets a shared note when its owner shares it with you, when you open its link, or when you tap Refresh in "Shared with me".
- When an owner stops sharing a note with you, the owner's Journal sends you a notification, and your Journal then removes the note from "Shared with me".

### Fixed

- A note that someone shares with you opens from its link. Journal now asks for the "Receive notes from people" permission when you sign in. If you do not have it, the link shows the permission prompt, and the note opens after you grant it.

## 2.73.27 (2026-11-24)

### Fixed

- On iPhone, Settings → Diagnostics → Share opens the normal share sheet again, instead of a small sheet cut off at the edge of the screen.
- Diagnostics no longer reports an error when a sync is skipped because another one is already running, and real sync errors now show their message instead of `[Array(1)]`.

## 2.73.26 (2026-11-24)

### Fixed

- The desktop app uses much less memory when you have many notes open in tabs. Only your current tab and the three you used most recently stay loaded. Other tabs reload when you switch to them, at the same scroll position.
- Charts and other live blocks you have scrolled well past unload, and load again when you scroll back to them.
- A note that changes on another device, or is edited by an agent such as Claude, now reloads once instead of twice.

## 2.73.25 (2026-11-24)

### New

- Native ARM64 builds for Windows and Linux.

## 2.73.24 (2026-11-23)

### Changed

- The pricing page now starts the Journal apps column with what the apps add, such as notes encrypted on your device and a Face ID, Touch ID or Windows Hello lock. The license terms are below it.
- The download page shows more features that only the apps have: a .md copy of every note in a folder, notifications and a daily reminder, the Services and Dock menus on a Mac, and export to a place you choose.

## 2.73.23 (2026-11-23)

### Changed

- The Download page shows the download for your computer first. The downloads for other computers are below it, in "Other platforms".
- On a Linux computer with an ARM processor, the Download page tells you that there is no ARM build yet and opens Journal in the browser. On a Windows computer with an ARM processor, it tells you that Journal for x64 runs through Windows 11 emulation.

## 2.73.22 (2026-11-23)

### New

- The home page has a download button for your computer: Mac, Windows or Linux.

### Fixed

- On the Agents page, the setup steps for Claude Desktop show correctly again: the step number is at the left and each step is a short row.
- On the download page, the "After you install" steps show correctly again.

## 2.73.21 (2026-11-23)

### New

- The download page shows what the apps add to Journal in the browser: notes encrypted on the device, an app lock and note locks, quick capture, the tray, share links that open in the app, and writing help from the Apple on-device model.

## 2.73.20 (2026-11-23)

### New

- In Search, you can narrow the results with filters: `tag:recipe` or `#recipe`, `folder:work`, `is:pinned`, `is:shared`, `is:public`, `before:2026-10-01` and `after:2026-10` (or `after:today`, `yesterday`, `week`, `month`). You can use filters with text or alone.
- While you type a filter, Search shows the tags, folders or values that complete it. Each filter shows as a chip below the search box. Tap the chip to remove the filter.
- On a phone, the Folder, Tag, Date and Pinned buttons below the search box add a filter.
- You can connect Claude Desktop to Journal without a terminal. On the "Use with Claude" page, download the Claude Desktop extension, open it, type your Homebase address and approve Journal MCP in your browser.

### Changed

- Search works with a screen reader: it announces the selected result and the result count, and Tab stays inside the search. Closing it returns focus to where you were.

### Fixed

- On Android, you can activate a license key. The app can now connect to the license server.
- In the iOS and Android apps, Export opens the share sheet. You can save the ZIP file to Files or Drive, or send it with AirDrop. In the desktop app, Export asks where to save the ZIP file.

## 2.73.19 (2026-11-23)

### New

- On iPhone, iPad and Android, the app can ask you to rate it. It asks one time for each version, after you write some notes.

## 2.73.18 (2026-11-20)

### Changed

- Android: on-device encryption is now an experimental option in Settings → Security, off by default, because it can be slow to open on large accounts.

## 2.73.17 (2026-11-19)

### Changed

- The desktop and phone apps now also encrypt the copy of your note list that makes the app open fast, and the copy of your last edits. They keep your Homebase sign-in in the system keychain, not in the app's web storage.

## 2.73.16 (2026-11-19)

### New

- In the Mac, Windows, iPhone, iPad and Android apps, you can lock a note or a folder. Use "Lock note" or "Lock folder" in its menu. A locked note shows only its title until you unlock it with Touch ID, Windows Hello, Face ID or your fingerprint. Search, the AI assistant, agents, export, widgets and the notes folder on disk do not show its text. Lock now locks it again.

## 2.73.15 (2026-11-19)

### Improved

- On Android, a large account that takes a moment to open now shows how far the opening has got on the loading screen.

## 2.73.14 (2026-11-19)

### New

- The iPhone, iPad and Android apps now encrypt the notes they keep on the device, with a key in the iOS Keychain or the Android Keystore that never leaves it. Settings → Security shows it.
- An optional app lock on the phone: Journal asks for Face ID, Touch ID or your fingerprint (or your passcode) before it shows your notes, with the same Lock now and "Lock after" as the desktop app.

## 2.73.13 (2026-11-19)

### New

- Settings → Security in the desktop app shows that your notes on this computer are encrypted.
- An optional app lock for the desktop app: Journal asks for Touch ID (or your password) on a Mac, or Windows Hello on Windows, before it shows your notes. Lock it any time with Lock now, or have it lock after it has been hidden for a while. While the lock is on, widgets, search and shortcuts show no note titles unless you turn on "Show notes outside the app".
- On Linux without a system keychain, the desktop app protects your notes with a passphrase instead.

### Changed

- Once a note is on your feed, the Share dialog's link preview shows the feed post: your identity domain and the post's link, with buttons to copy and open it.

## 2.73.12 (2026-11-19)

### New

- If the desktop app cannot open its encrypted notes (the key is missing from the system keychain, or the local data is damaged), you can reset the local data. The app then gets your synced notes from your Homebase again.

### Changed

- The desktop app encrypts the notes it keeps on your computer. The key is in the system keychain. After the update, the app gets your notes from Homebase again.
- The desktop app removes the unencrypted notes database that older versions kept on your computer. If that database has changes that did not sync, the app syncs them to your Homebase first.

## 2.73.11 (2026-11-19)

### Fixed

- Find in a note now moves the view to the match. It does this when you type, and when you use Enter or the arrows, also with only one result. It opens a closed toggle and scrolls a code block sideways to the match.
- The Find bar stays in the visible part of the note, also when you scroll down a long note.
- The next and previous match scroll to the middle of the note, so the Find bar does not cover them.

## 2.73.10 (2026-11-18)

### New

- The note list shows "On your feed" or "Public link" next to the time of a note that you shared.

### Fixed

- When you publish a note to the feed, each link preview in the note is now a link in the post. Before, it was lost.
- Update on feed changes the post that you published before. It does not publish a second post after you edit the note or its title, or after a sync from a different device.

## 2.73.9 (2026-11-18)

### Changed

- When a table is wider than the note, its first column now stays in view while you scroll the other columns sideways. This works in the editor and on shared notes. A table that fits does not change. A first column wider than 40% of the note is not pinned.

### Fixed

- A note cover no longer makes the editor fail to load when its image finishes loading while the page changes size.

## 2.73.8 (2026-11-18)

### Changed

- In a table, one cell with a lot of text no longer makes its column very wide and squeezes the other columns. A column that you did not resize is now at most 22rem wide. A column that you resized keeps its width.
- When a table is wider than the note, the edge that has hidden columns now fades. The fade shows on the right, on both sides, or on the left, and it goes away when the table fits. It works in the editor and on shared notes.

### Fixed

- Focus mode now leaves only the note on screen in a narrow window and on phones and tablets. The Exit Focus button shows for a moment on entering, then hides; scrolling and typing do not bring it back. Move the mouse to the top edge of the window, or tap the top of the screen, to show it again. Esc now leaves focus mode while you are typing, after closing any open menu first.
- On a phone, a table row with a lot of text in one column is no longer much taller than it needs to be. Long text columns now keep their natural width, up to 22rem, and the table scrolls sideways, instead of squeezing into narrow columns that leave empty space under the short cells.

## 2.73.7 (2026-11-18)

### Changed

- Images in a note keep their size while they load, so the text below them does not jump when you scroll. A small blurred copy of the image shows in its place until the full image arrives. This works in the editor and on the share page.
- Journal MCP: `get_note` can return `data-width` and `data-height` on an `<img>` tag. They hold the size of the image in pixels. Keep them when you edit the note.

### Fixed

- A table with long links in its cells now fits the note column, and the long links break onto more lines. Before, the last columns were cut off.
- With a mouse or trackpad, a narrow window now shows the editing toolbar and the format bar on selected text. Tools that do not fit go into a More menu. In focus mode the toolbar hides and the format bar stays.
- The format bar on selected text now stays fully inside the window, even in narrow windows or when the selection is at the edge of a line. If there is no room above the selection, it appears below it.

### Improved

- In the iOS, Android and Mac apps, approving more access for Journal (publishing to your feed, fixing the journal drive from Diagnostics) now opens your owner console outside the app, in the system browser sheet, and brings you back to where you were when you approve.

## 2.73.6 (2026-11-17)

### New

- Galleries have a Per row setting in their toolbar: Auto, or 1 to 6 images per row. Grid, masonry and row galleries use it, on the share page and in your feed too. On a phone a gallery shows at most 2 per row.
- Journal MCP: galleries take `data-columns="1"` to `"6"` in markdown, and `get_note` returns it.

## 2.73.5 (2026-11-17)

### New

- In the Share dialog, Feed has a Summary field. Write one to three sentences about the note. Your feed shows the summary with the post and in its link previews. Journal keeps the summary on the note, and uses it again when you update the post.
- Journal MCP: `publish_to_feed` has an optional `summary`. Journal keeps it on the note, as it does the summary from the app.

## 2.73.4 (2026-11-17)

### New

- On a shared note's public page, you can open an image at full size. Click or tap the image, or select it and push Enter. Push Esc to close it.

### Changed

- A grid gallery shows each image fully. The grid does not cut the sides of an image to make it square.

## 2.73.3 (2026-11-17)

### New

- In the desktop app, you can look for updates when you want. Select **Check for Updates…** in the tray menu. On a Mac, this item is also in the Journal menu.

### Changed

- The desktop app looks for updates every 4 hours, and when the computer wakes from sleep.
- When you select **Later** for an update, the desktop app installs the update when you quit it. The next time you open the app, it is the new version.

## 2.73.2 (2026-11-17)

### New

- On a Mac, when you click a Journal share link in Mail, Messages, Notes or a different app, the link opens in the Journal app.

### Fixed

- On a Mac, after you update the app with **Restart now**, the app opens in its pinned Dock icon. It does not show as a second icon.

## 2.73.1 (2026-11-17)

### Changed

- On a Mac, the menu bar icon is a quill with no background. It changes color with the menu bar in light and dark mode.

## 2.73.0 (2026-11-16)

### Changed

- On Mac, Windows and Linux, Journal installs only the updates that your license key gives you. A license key gives one year of updates. When a new version comes after that year, Journal does not install it and tells you one time. Renew your license key to get it: Journal then installs it at the next update check. During the trial and without a license key, Journal installs all updates.

## 2.72.0 (2026-11-16)

### Changed

- The website starts with private, encrypted notes, on a shorter home page. Phone screenshots now appear on an iPhone, and desktop screenshots in a Mac window. The download page shows the three steps to start: install, create a Homebase identity (closed beta) and sign in.
- On the website, the pricing and buy pages say that a license key is for Mac, Windows and Linux.
- The sign-in page has its previous design again. The welcome step for a new device uses the same design.
- New versions of Journal+ for iPhone, iPad and Android go to the App Store and Google Play on the same day as the web app.
- After you update the Journal+ app on Mac, Windows, Linux, iPhone, iPad or Android, sign in one time again. Your notes come back from your Homebase identity.
- The buy page no longer names the payment provider or shows a coupon code, and the renew form stays hidden until keys can be renewed.
- The app is called Journal everywhere. "Journal+" is now only the name under the icon on iPhone and Android, and the Mac, Windows and Linux apps are named Journal.

### Fixed

- On an iPhone, the top bar stays in its position when the keyboard opens. Before, it moved up and off the screen. The field that you type in stays above the keyboard.
- The Journal+ app no longer stops at start with "port 47821 is in use" when a test copy of Journal runs on the same computer.
- On iPhone and iPad, a journal.cloudx.run link to a shared note opens Journal+.
- The desktop and mobile apps no longer show "App ready to work offline" or the "New version available" prompt. Updates come from the store or the desktop updater.
- On a phone, Unlock in Settings → Purchase opens the purchase screen. Before, it closed Settings and showed nothing.
- On Windows and Linux, opening Journal while it is already running focuses the open window instead of showing a "port in use" error.

### Added

- The download page now links to the Mac, Windows and Linux installers.

## 2.71.1 (2026-11-16)

### Added

- Journal+ desktop apps for Mac, Windows and Linux. Try every feature for 3 days, then unlock it with a one-time purchase that includes a year of updates.

## 2.71.0 (2026-11-16)

### New

- On an iPhone or iPad with Apple Intelligence, writing help (autocomplete, grammar and rewrite) can use the Apple on-device model. It is built in, so there is nothing to download. It is the default on these devices. You can select a different model in Settings → AI. The assistant continues to use its own model.
- When you open Journal for the first time on a device, a welcome screen tells you what Journal is and why it uses a Homebase identity. Use "Create your Homebase identity" to get an identity (sign-up is in closed beta), or "I have an identity" to sign in.
- In the iPhone and iPad app, the welcome screen shows the trial: 3 days free, then a one-time unlock at the App Store price.

### Changed

- Search is faster when you have many notes.
- Search finds a word while you type it.
- In search, put words in quotes (`"garden recipe"`) to find only that phrase. Put a minus sign before a word (`-recipe`) to remove the notes that contain it.
- Search opens faster: it loads your 30 latest notes instead of the whole library, and the list no longer flashes a spinner while you type. A small spinner shows in the search field instead.
- Each search result shows its folder, when it changed and its tags, and the part of the title that matches your search is marked.
- Search ignores accents: `cafe` finds "café" and `zurich` finds "Zürich". It also finds notes by their tags, listed under title matches and above body matches. Notes written before this update are re-indexed in the background a short while after the app opens.
- The MCP `search_notes` tool matches notes that hold every word of the query, ignoring case and accents, and "double quotes" keep a phrase together. It lists title matches first, then tag matches, then body matches, each with a snippet of the text around the match. It also takes `folderId`, `tag`, `modifiedAfter` and `modifiedBefore`, and keeps note text it has read so repeated searches are faster.
- The sign-in page on a computer has new text, and the dots that did nothing are gone. "Welcome back" shows only on a device that signed in before.

### Fixed

- A note that you can only view shows no controls to change its images, callouts or toggles.
- A read-only note shows its tags. On a computer, the Contents button stays available.
- After the app becomes read-only, live blocks show the latest saved state.
- If the app cannot check this device, "Save a copy" tells you. Before, it gave the wrong reason.
- On Android, journal.cloudx.run share links open the Journal app installed from Google Play.

### Added

- You can now buy Journal+ on the website: a one-time purchase with a year of updates, delivered as a license key.

## 2.70.0 (2026-11-13)

### New

- When you pick a search result that matches the text of a note, the note opens with Find on the word that matched, and the first match is in view.
- Press Cmd+F (Ctrl+F) to find in the open note, also when the cursor is in the title or on the note list. Press Cmd+H (Ctrl+H) to find and replace. The desktop toolbar has a Find button.

## 2.69.0 (2026-11-13)

- Notes written by AI agents through the Journal MCP now show callouts correctly when the agent puts a title on the marker line (`> [!warning] Fix first`) or uses GitHub-style types like `[!NOTE]` or `[!CAUTION]`. Before, these appeared as a plain quote with the raw `[!warning]` text.

### New

- On a Mac, click the Journal icon in the menu bar to open quick capture below it. Type a note and press Cmd+Return to save it. A right click on the icon opens the menu.
- On a Mac, Settings > Appearance has "Show in menu bar only". It removes the Journal icon from the Dock. You do not have to restart Journal.
- The iOS app can run on-device AI on iOS 26. It needs an iPhone 15 Pro or later, or an iPad with 8 GB of memory. On other devices, AI stays hidden.
- Before a model downloads on iOS, the app tells you that the download can use cellular data.
- Sometimes a model is too large for your device, and the app closes while the model loads or runs. The next time you open the app, it tells you "This model was too large for this device." It does not load that model again.
- On iPhone and iPad, you can start a free 3-day trial from the App Store. After the trial, you can unlock Journal with one in-app purchase. Your notes stay readable if you do not buy.
- Restore purchases gets back your unlock and your trial date after you delete and install the app again, or on a different device with the same Apple Account.

### Changed

- The quick capture window closes when you click outside it. Journal keeps your text for the next time.

### Fixed

- Switching between folders is smoother. The note list no longer draws each note again several times when you open a folder.
- Search no longer lists notes in Trash or Archive, which could not be opened from the results and took up result slots.
- Search now finds the same text on every device: note-link labels, image alt text and math in a note are searchable, and a sync that brings no note body no longer wipes its searchable text.

## 2.68.0 (2026-11-12)

### New

- In the native app, Settings > Security has "Show notes outside the app". When you turn it off, widgets, search, shortcuts and the watch show no note titles or text.

### Changed

- When the 3-day trial of a native app ends, your notes become read-only on that device. You can still open, read, search and export all your notes, and sync gets changes from your other devices. A banner at the top tells you that your notes are read-only. Tap Unlock to see how to keep writing. Your notes are never deleted.
- On a phone, Settings starts with your account and when it last synced. Agent access is in a "Privacy & agents" group, and Diagnostics is "Troubleshooting" in About.
- On a phone, Settings does not show AI, Keyboard shortcuts or the note width. These do nothing on a phone.
- On Android, Settings uses full-width rows below section labels.
- In the apps, Settings does not use the word "browser". It does not show the web push rows or the browser agent (WebMCP), and Storage used does not show the browser quota.
- In the desktop apps, Keyboard shortcuts show ⌘ on macOS and Ctrl on Windows and Linux.

### Added

- The native apps start with a 3-day free trial. The sidebar shows how many days are left, and when the trial ends you can enter a license key. Your notes stay on your Homebase, and the free web app keeps working.
- Settings → License shows your license key (only its last 4 characters), how long you get updates, and lets you remove the key from a device to free one of its 5 activations. A license keeps working offline for 60 days.
- The web app has a "Get the desktop app" link in Settings → About.

## 2.67.0 (2026-11-12)

### New

- In the desktop app, Journal has a tray icon with "New note" and "Quit". When you close the window, Journal stays open in the tray and continues to sync.
- In the desktop app, you can set Journal to start when you log in (Settings, Appearance, Desktop).
- In the desktop app, only one copy of Journal can run. When you open it again, the open window comes to the front.
- In the desktop app, press Ctrl+Shift+J (Cmd+Shift+J on a Mac) anywhere, even when Journal is hidden, to open a small quick-capture window. Type a note (the first line is the title) and press Ctrl+Enter (Cmd+Enter) to save it to Main. Esc closes the window and keeps what you typed for next time.
- You can change the quick-capture shortcut in Settings, Shortcuts. In a Linux Wayland session the shortcut is not available yet.

### Changed

- The desktop app has a new icon that matches the icon of the phone apps.
- In the Android and iPhone apps, the status bar (and on Android the navigation bar) follows the theme you chose in Journal, also when it is different from the theme of your phone. Android remembers it from the last launch.
- In the iPhone and iPad app, sign-in opens in a system sign-in sheet that can use your saved Safari passwords. On Android it opens in a Custom Tab, and in the Mac app it opens in your default browser. Then you go back to the app.
- In the phone apps, external links and "Create an identity" open in a browser sheet on top of the app. In the desktop apps, they open in your default browser. Before, these pages replaced the app screen.

### Fixed

- The assistant now sees the headings of a long open note when you ask it a question, so it no longer answers from the title alone.
- In the iPhone app, the screen is not blank when you open the app after a long time in the background. The app shows the note you had open, at the same scroll position.
- When the app or the browser loads a note again, the note opens at the position where you left it.

## 2.66.10 (2026-11-12)

### New

- When the Journal app is on your phone, a link to a shared note on journal.cloudx.run opens in the app. On a computer, journal:// links open the app.

### Fixed

- In the iOS, Android and desktop apps, links to shared notes and folders start with https://journal.cloudx.run. Before, they started with localhost and did not open for other people.
- When a sync fails (the server is down, the network can't reach it, or you need to sign in again), the sync status now shows a sync error until a sync works. Before, it went back to "Synced" as if nothing had happened.
- In the app, Settings → Data & storage does not show the browser "Protect" control. That control did not work in the app. Settings now shows that your notes are stored in the app on this device.
- In the iPhone app, a swipe from the left edge goes back to the previous screen, as in Safari.
- In the Mac app, a two-finger swipe on the trackpad goes back and forward.

## 2.66.9 (2026-11-12)

### Fixed

- After you archive the open note, Back goes to the screen you were on before. Before, Back showed "Note not found".
- In the iOS app, the sidebar shows your profile photo. Before, it showed only your initials.

## 2.66.8 (2026-11-11)

### New

- You can publish a note to your Homebase feed. In the Share dialog, select **Publish to feed**. The note does not have to be public. When you publish a note again, Journal updates the same post.
- The first time you publish, Homebase asks you for permission to write to your public posts. If you do not give permission, Journal does not publish the note.
- Journal applies your crop, rotation and flip to the images in the post, and removes their location data.

### Changed

- Live blocks (html, react, mermaid and svg code blocks) now come from a separate package, `@2002bishwajeet/live-blocks`. Other apps, for example the Homebase feed, can use this package to show live blocks as Journal shows them. In Journal, live blocks look and work as before.
- On a phone, the formatting toolbar floats a little above the keyboard, with rounded ends and a gap at each side. When you scroll it, it stops at the start of a group of buttons, and at either end it stretches a little and springs back.

### Fixed

- On a phone, the line you are typing on no longer hides behind the formatting toolbar when the keyboard opens.
- When an AI agent edits a note that is public by link only, the note stays off your public page. Before, the edit put it back on the page.

### Added

- On a phone, the formatting toolbar now ends with a Hide keyboard button. You can also close the keyboard by dragging the note down.

## 2.66.7 (2026-11-11)

### Fixed

- In the iPhone app, the formatting toolbar stays above the keyboard while you type. Bottom sheets and dialogs also stay above the keyboard.
- In a browser where you use Journal, the pages of the Journal website (for example Pricing) open correctly. Before, these pages opened the app.
- After you move the open note to Trash, Back does not open that note again. Before, Back showed "Looking for this note…" and did not stop.
- A link to a note in Trash or in the Archive shows "Note not found" and a button to go back. Before, it showed "Looking for this note…" and did not stop.
- When the app opens on the newest version, it does not show "New version available" anymore.

## 2.66.6 (2026-11-11)

### Changed

- The assistant can now read all of a long note. It first gets the headings of the note, then it reads the part under one heading.

### Fixed

- On a phone, when you go back immediately after you open Settings or a sheet, the app closes it.

## 2.66.5 (2026-11-11)

### Changed

- When you move a note to Trash, the app deletes the version history of that note. If you restore the note, it has no history.

## 2.66.4 (2026-11-10)

### Changed

- The local database is smaller, so the app opens faster and uses less memory. The app removes old log files that it does not need. Version history keeps fewer weekly versions of large notes, and the app removes old versions once a day, also for notes that you do not edit. Version history still shows one version for each day of the last 30 days.

### Fixed

- When you sign out, the app fully removes the notes and folders on this device. The next identity that signs in on the device does not see them.

## 2.66.3 (2026-11-10)

### Fixed

- After you undo or redo a change, the note list preview and search show the correct text. The app also saves the change.

## 2.66.2 (2026-11-10)

### New

- Settings > Diagnostics now shows how much space each part of the local database uses, and the average and largest size of a note.

### Fixed

- The note list scrollbar no longer disappears behind the group headers (Pinned, Today, and so on).

## 2.66.1 (2026-11-10)

### Fixed

- Back no longer gets stuck on notes with live blocks that changed while open.
- On a phone, when you scroll a note over an HTML or React block, the note scrolls. The block scrolls only when its content is taller than the block can show.
- Opening a link to a note that has not synced to this device yet now waits for it instead of saying "Note not found".

## 2.66.0 (2026-11-09)

### Changed

- Qwen3 4B, Qwen 2.5 3B and Hermes 3 3B are no longer available for the assistant. Qwen3.5 2B does more tasks correctly. If you used one of them, the assistant now uses Qwen3.5 2B.

## 2.65.0 (2026-11-09)

### Changed

- The assistant uses a new default model, Qwen3.5 2B. It does more note edits correctly than Qwen3 1.7B.
- Settings → AI shows Qwen3.5 4B as "Higher quality". It is more accurate, but it is slower and uses more memory.
- If you use Qwen3 1.7B now, the assistant continues to use it. You do not have to download a new model. To change the model, go to Settings → AI.
- Before a model for the assistant downloads, the dialog shows how much memory the computer needs.
- If the assistant model does not load because the GPU does not have sufficient memory, the assistant tells you which smaller model to try.

## 2.64.0 (2026-11-09)

### New

- Export a note as a PDF: in the note menu, select **Export to PDF**, then select **Save as PDF** in the print dialog. The PDF uses the light theme and shows each toggle open. Live blocks show as they are on the screen.
- On a shared note's page, readers can select **Download PDF**.

## 2.63.0 (2026-11-09)

### New

- Agents can ask to share a note. An agent can ask to make a note public, to share it with people or circles, or to stop sharing it. The note then shows the request with Review and Decline. Nothing is shared until you confirm in the Share dialog. To let agents ask, turn on "Let agents ask to share notes" in Settings → Agent access. An agent can always make a public note private.

## 2.62.1 (2026-11-08)

### Changed

- On a phone, the note scrolls under the note header. The header is translucent and blurs the text below it.
- On a phone, the tab bar has the same translucent material and divider line as the note header.

### Fixed

- In light mode, the Text and URL fields in the Link sheet have a visible border.

## 2.62.0 (2026-11-08)

### New

- The Share dialog has a Copy link button for a note that is not public. The link opens the note for the people you shared it with. Other people see "You don't have access to this note".

### Changed

- A share link for a note that does not exist shows "Note not found". A link for a note that is not public shows "You don't have access to this note", with a Sign in button when you are not signed in.

## 2.61.4 (2026-11-08)

### Fixed

- On Android, the installed app opens when an earlier copy of it is asleep in the background. Before, it stayed on the start screen until the "taking too long" message showed.

## 2.61.3 (2026-11-05)

### Fixed

- When you paste a share link into a chat app for the first time, the preview shows the note's title and image more reliably. Before, a slow first request sometimes gave the general Journal preview.

## 2.61.2 (2026-11-05)

### Changed

- On a phone, the dim behind a sheet is lighter in light mode. It fades with the sheet, and it becomes lighter while you drag the sheet down.
- On a phone, rows in action sheets and pickers change color while you press them. Cancel is a separate outlined button.
- On a phone, the note header has the same height as the list headers. Its line and its small title show when you scroll the note.
- On a phone, when you zoom an image in the viewer, the buttons and the caption go away. They come back when you zoom out.

## 2.61.1 (2026-11-05)

### Fixed

- A list item that starts with a link preview keeps the text that follows it. Before, notes written by an AI assistant or imported from markdown lost that text.

## 2.61.0 (2026-11-04)

### Changed

- On a phone, the note list shows more notes on the screen. Each row shows the title, then the time and the preview on one line, then the tags.
- On a phone or tablet, rows and menu items show a highlight while you touch them.
- On a phone or tablet, menus have larger text and open and close more smoothly.
- On a tablet, Trash and Archive have wider margins, and long previews stop before the right edge.
- On a phone, dialogs, sheets and Settings use the same spacing and close button position. Settings slides up from the bottom like the other full-screen sheets.

## 2.60.1 (2026-11-03)

### Fixed

- When you share a note with a person to view, the person gets access. Before, the Homebase server refused the viewer circle and the person did not get the note.

## 2.60.0 (2026-11-03)

### New

- When you are not signed in, journal.cloudx.run shows a page about Journal. Select "Open Journal" to sign in.
- When you are signed in, journal.cloudx.run opens the app, as before. Links to your notes and the installed app do not change.
- When you sign out, Journal shows the page about Journal.

### Changed

- In Trash, "Delete forever" asks you to confirm before it deletes the note. On a phone, a sheet opens at the bottom of the screen. On a computer, a dialog opens.

## 2.59.0 (2026-11-03)

### Changed

- Live blocks run again as soon as a note opens. You do not select Run.
- A link that a block from someone else opens shows where it goes first. You see the host and the full address before you open it.
- An HTML or React block in a note that you did not write has a thin edge. This shows that the block is not part of the app.

### Fixed

- Making a note public right after you edit it now publishes those edits. Before, the share page could show the note as it was before the edits.
- On a phone, Trash rows stay inside the screen and show when each note was last edited. A long press on a row opens Restore and Delete forever.
- On an iPhone, Back no longer opens the last note again and again after the app comes back from the background. Back now goes to the previous screens.
- On an iPhone, the edge swipe goes back in Settings and in the other full-screen dialogs. Before, the swipe did nothing while a dialog was open.

## 2.58.0 (2026-11-03)

### Changed

- On a phone, screens, sheets, dialogs, the tab bar and the New note button move in the same way. A new screen slides in over the previous screen. The previous screen moves a short distance and becomes darker, as on iOS.
- On a phone, the image toolbar fits in one row. The other image actions are in a "…" sheet.

### Fixed

- On an iPhone, the status bar above Settings, Share Note, Share Folder and Version history has the same colour as the screen. It is not a grey band.

## 2.57.0 (2026-11-03)

### Changed

- An HTML or React block that you possibly did not write does not run until you select Run. This applies to a note that is shared with you, a note on a share page, and a note that an agent or a collaborator changed last. If you edit that note, a block that waited for Run still waits until you run it. After you run a block, it runs automatically on this device until its code changes.
- A block can open a link only when you click that link.

### Fixed

- On a phone, a long press on a note opens its actions in a sheet at the bottom of the screen. All actions are on the screen, they are easier to tap, and keyboard hints do not show.

## 2.56.0 (2026-11-03)

### Changed

- On a phone, the Notes tab and the Shared tab each keep their own screens. When you go back to a tab, you are where you left it, and Back goes through that tab's screens.

## 2.55.0 (2026-11-03)

### Changed

- On a phone, Share folder opens as a full sheet below the status bar. The Share folder button stays at the bottom, in reach of your thumb.
- On a phone, sync status and "Shared" open as sheets from the bottom of the screen. Their buttons are easy to tap.

## 2.54.1 (2026-11-03)

### Changed

- A Mermaid diagram cannot show an image from the web.

### Fixed

- A Mermaid diagram is drawn in a sandboxed frame, as an HTML block is. Before, a fault in Mermaid could let a shared note run code in the app.

## 2.54.0 (2026-11-03)

### Changed

- On a phone, Settings is now a list of sections. Tap a section to open its page. Tap Back to return to the list.
- On a phone, Settings has a large title and a Done button.
- Sign out is now one full-width button at the bottom of the Account page.
- The Account page shows your identity in the normal font.
- On a phone, the Sync status is on one line, and Sync now is a full-width button below it.
- Back from a note that you open from Diagnostics goes to the screen under Settings.

### Fixed

- The home page and the pricing page include Cursor in the list of agents that can use the Journal MCP server.
- In `llms-full.txt`, the operations of the `edit_block` tool show as sub-bullets of its `op` input.

## 2.53.0 (2026-11-02)

### Changed

- When the assistant proposes a change to a public note or a note in a shared folder, the card shows "Will be public".
- The assistant treats the text in your notes as data. It does not obey instructions in a note.

### Fixed

- A live block in a note cannot go to another web address in its frame. Before, a block could send its saved data to a different site when you opened the note.
- An agent cannot add an external image, link preview or diagram URL that can send note text to another site.
- When an agent writes to a public note, the result tells you that the note is public.

## 2.52.5 (2026-10-28)

### Fixed

- In a narrow editor, the formatting toolbar stays on one row. Scroll it to the side to see more buttons.

## 2.52.4 (2026-10-28)

### Fixed

- In "People with access", your photo shows immediately. Other people show their initials while their photo loads, not a spinner.

## 2.52.3 (2026-10-28)

### Fixed

- On a phone, the status bar colour now agrees with the theme that you select in Settings, and with the top of the screen (the sidebar on the home screen).

## 2.52.2 (2026-10-28)

### Changed

- Settings → AI and the assistant panel show an "Experimental" label. A line tells you that the on-device assistant runs only on this device and is slower and less capable than AI agents connected through MCP. It has a link to set up an agent.

## 2.52.1 (2026-10-28)

### Fixed

- On a phone, a tapped link, note link or gallery button does not stay highlighted after the tap. Only one gallery layout shows as selected.
- On a phone, the previous, next and dot buttons of a gallery carousel are larger and easier to tap.
- On an iPhone in landscape, text does not become larger.

## 2.52.0 (2026-10-28)

### Changed

- When you make a new note from a tag list, the new note has that tag. The note stays in Main and shows in the tag list.

## 2.51.0 (2026-10-28)

### Changed

- On a phone or a tablet, the home screen and each list show their name in a large title. When you scroll, the name moves into the top bar.
- On a phone or a tablet, an empty list tells you what it is for. An empty folder has a New note button.
- On a phone, Log out is no longer on the home screen. To sign out, open Settings, then Account.
- On a phone or a tablet, Empty Trash is in the More menu of Trash. The app asks you to confirm before it empties Trash. A computer also asks you to confirm.

## 2.50.1 (2026-10-28)

### Changed

- The Share dialog and the "Shared" popover show each person with their photo and name, and each circle with its member count. The text has better contrast in light and dark mode.
- The search field in the Share dialog has a clearer border. On a phone, the field is easier to see.

### Fixed

- In the Share dialog, Escape clears the search first. Before, Escape closed the dialog and the people that you added were not saved.
- On a phone, the "Shared" popover stays away from the edge of the screen.

## 2.50.0 (2026-10-28)

### New

- On a phone, a tab bar is at the bottom of the screen. Its tabs are Notes, Shared, Search and Settings. The Shared and Settings rows no longer show on the home screen. A tablet or a computer keeps its layout.
- On a phone, the New note button is above the tab bar. It does not show on the Shared list.

## 2.49.1 (2026-10-28)

### Fixed

- On a phone, the sign-in, share and error pages fit the screen when the address bar is shown.

## 2.49.0 (2026-10-28)

### New

- On a phone, the More button in a note opens a sheet with all note actions. You can pin, share, move, archive or trash the note, and find text in it.
- On a phone, you can open the contents of a note. Tap a heading to go to it.

### Changed

- On a phone, the Back button in a note is bigger and shows the name of the folder it goes to.
- On a phone, the small title in the note header shows only when the big title is out of view.
- On a phone, a new note opens with the cursor in the title.

## 2.48.1 (2026-10-28)

### Fixed

- On a phone, Back closes a sheet also when you push it immediately after the sheet opens.

## 2.48.0 (2026-10-28)

### Changed

- When you ask the assistant a question, it does not change your notes.
- The assistant reads the open note before it edits the note.
- The assistant does not make the same change two times in one request.
- The assistant can add text at the end of the open note. You accept or reject the change in the note.

## 2.47.2 (2026-10-28)

### Fixed

- On a phone, the resize handles show only on the selected image.

## 2.47.1 (2026-10-28)

### Fixed

- On a phone, the image toolbar shows only when you select the image. It is now inside the image and does not cover the text above it.

## 2.47.0 (2026-10-27)

### Changed

- On a phone, Link, Emoji, Table, Text alignment and the callout type open as a sheet above the keyboard.
- On a phone, the Link sheet has a Text field, a URL field and a Remove link button.
- On a phone, you set the size of a table with two counters.
- On a phone, the slash menu shows above the keyboard toolbar, with large rows.

## 2.46.0 (2026-10-27)

### Changed

- One Share dialog replaces Mark as Collaborative, Edit Sharing and Revoke Collaboration. Use "Share…" in the note menu.
- In the Share dialog, you add people and circles and give each one a role. A circle can be Editor or Viewer.
- The public link of a note is under "General access" in the same Share dialog.
- A shared note stays in its folder. You can move a shared note to a different folder.
- A note that a person shares with you has "Remove from my list". This removes the note from this device only.
- The "Shared" badge on a note shows the circles and people that can open the note.

## 2.45.0 (2026-10-27)

### Changed

- On a phone, an image opens in a full-screen viewer. Swipe down to close it. The Close and Download buttons stay below the status bar.
- On a phone, the image editor fills the screen. Cancel and Apply are in the top bar. The crop handles and the tools are bigger, to touch with a finger.

## 2.44.1 (2026-10-27)

### Fixed

- When you open a folder or note while the app starts, the app does not move you back to the last note.

## 2.44.0 (2026-10-27)

### Changed

- On a phone, Move to folder shows the folder that holds the note, with a check mark.
- On a phone, Move to folder has a New folder row. The note moves into the new folder.
- On a phone, Move to folder has a search field when you have many folders.
- When a part of the app shows an error screen, the browser console now shows the full error text and its stack. This helps to find the cause of an error on iOS.

## 2.43.0 (2026-10-27)

### Changed

- On a phone, buttons and links dim when you press them, and a fast double tap on a button does not zoom the page.
- On a phone, the remove button on a tag and the image controls are always visible.
- A long press on a button or a row does not open a system preview. Note text, code and images stay selectable.

## 2.42.0 (2026-10-27)

### New

- You can share a note with a person by their Homebase identity. That person can read the note but cannot change it. Use "Add a person" in the Mark as Collaborative dialog.
- To change who can see a shared note, use Edit Sharing in the note's menu.

## 2.41.1 (2026-10-27)

### Fixed

- A note holds at most 24 images, which is what Homebase accepts. Adding more now shows a message ("This note holds at most 24 images. Split it, or link a new note.") instead of starting an upload that fails.

## 2.41.0 (2026-10-27)

### New

- On a phone, Move to folder opens as a sheet from the bottom of the screen, and Version history opens as a full-screen sheet. Pull a sheet down to close it.

### Fixed

- On a phone, the line you type on stays above the toolbar and the keyboard.
- On a phone, the last line of a note scrolls above the toolbar.
- On a phone, the slash, emoji and note link menus move when the keyboard opens.
- On iOS Safari, the text that you type just before you reload or leave the page stays in the note.

## 2.40.1 (2026-10-27)

### Fixed

- The assistant panel now counts only the tool steps, not the error row.
- With the assistant panel open, the editor toolbar wraps and no icon is cut off.
- With the assistant panel open, a toast shows to the left of the panel and does not cover the message box.
- On an iPad in landscape, the editor shows one formatting toolbar. Before, it also showed the phone toolbar at the bottom.

## 2.40.0 (2026-10-27)

### Changed

- On an iPad held upright, Journal shows the note list and the open note side by side. To see your folders, tap the arrow at the top of the list.

## 2.39.3 (2026-10-26)

### Fixed

- Desktop: with no note open, the editor shows the Start Writing page with Create New Note again, instead of "No notes open".

## 2.39.2 (2026-10-26)

### Fixed

- On an iPhone, photos upload again. In version 2.38.2, image uploads failed with "The world has ended".
- Images that did not upload for this reason try again automatically after you update the app.

## 2.39.1 (2026-10-26)

### Changed

- When no app owns your journal drive, Settings > Diagnostics shows "Fix in owner console". One approval on your owner console gives the drive to Journal and also fixes share notifications.

## 2.39.0 (2026-10-26)

### New

- On a phone, a round New note button is at the bottom right of the folder list and the note lists. It replaces the New button in the list header. A tablet or a computer keeps the New button.

## 2.38.3 (2026-10-26)

### Fixed

- The links from Journal to the journal drive and to a note on your owner console open the correct page again.

## 2.38.2 (2026-10-26)

### Fixed

- On an iPhone, large images (for example, screenshots) upload again. Before, Homebase refused their previews because they were larger than 1 MB.
- Images that did not upload for this reason try again automatically after you update the app.

## 2.38.1 (2026-10-26)

### Fixed

- App icon: the install icon on Android and in Chrome has its colours again (the beige background and the cream tile).

## 2.38.0 (2026-10-26)

### New

- Diagnostics shows each image that did not sync, with a preview. Use Retry or Discard for one image, or Discard all for all of them. Journal asks before it discards. A discarded image stays in the note on this device, but it does not sync.
- The sync status menu and Settings › Account show how many changes did not sync, and open Diagnostics.

### Fixed

- When your Homebase refuses a change, Journal stops sending it again and again. Settings › Diagnostics shows the reason that your Homebase gives. Problems with the connection or with the server still retry after a pause.
- A note can have only 25 files on your Homebase, and the note text is one of them. Diagnostics now tells you when an image goes above this limit.

## 2.37.0 (2026-10-26)

### Changed

- In Settings, Diagnostics, "Share notifications are off" now has a "Fix in owner console" button. It opens the extend-permissions page of your owner console, and you approve the change there. This needs an up-to-date owner console; on an older one, the manual steps under "Do it by hand" are the safe path.
- The step "Assign to an app" is no longer part of "Share notifications are off", because share notifications do not need it. It has its own notice now.

## 2.36.1 (2026-10-26)

### Fixed

- Note list (phone): the New button has its compact size again. Its tap area stays 44 px tall.

## 2.36.0 (2026-10-26)

### Changed

- On a phone, the Back button and the Back swipe now close a dialog or sheet and stay on the same screen. Back inside a note or a list now goes to the screen you came from, including after you open a note from Search.
- On a phone, the note list has one header with Back, Sort and New. The buttons are bigger, and the date headings stay at the top while you scroll. Opening a folder or a note slides the new screen in from the right, and the Back button slides it back. The Back swipe keeps Safari's own animation.

## 2.35.1 (2026-10-26)

### Fixed

- In Safari on iPhone and iPad, Journal no longer stays on the loading screen when it opens a new page of the app.
- If Journal does not open within 20 seconds, the app shows a Reload button. You are no longer stuck on the loading screen.

## 2.35.0 (2026-10-26)

### New

- On iPhone and iPad, the home screen app now opens with a launch screen that matches the app. It is light or dark to match your phone's appearance when you added the app to the home screen.

## 2.34.0 (2026-10-26)

### New

- Search shows the notes you opened recently and your recent searches. A note you opened recently also ranks a little higher in the results.

## 2.33.0 (2026-10-26)

### Changed

- When share notifications are off, Settings > Diagnostics shows only the owner console steps that your journal drive still needs.
- The install dialog in Chrome now shows screenshots of the app.
- On Android, the app icon fills the shape of the icon mask.
- On iOS, the Home Screen icon is named "Journal".

### Fixed

- The assistant does not propose an edit again after you reject it or after it fails. After two such edits, it answers the question.

## 2.32.1 (2026-10-26)

### Fixed

- On a phone or tablet, tapping a text field no longer zooms the page. You can now pinch to zoom in the app.
- The sign-in screen fits a phone screen. Its error message is easy to read in light and dark mode.

## 2.32.0 (2026-10-26)

### Fixed

- On a phone, a normal scroll through your notes no longer opens the delete button on a note. Swipe left to show it. Only one note stays open, and it closes when you scroll or tap outside it.
- On a phone, pull down to refresh no longer scrolls the list at the same time.

## 2.31.0 (2026-10-26)

### Changed

- On a phone, Search now fills the whole screen and has a Cancel button. The results stay above the keyboard.

## 2.30.1 (2026-10-26)

### Fixed

- The sidebar no longer shows a collapse button on phones and tablets.
- The sidebar fills the full width on tablets.
- Sidebar buttons and rows are now large enough to tap on touch screens.

## 2.30.0 (2026-10-26)

### Fixed

- Settings › Diagnostics now tells you when your journal drive blocks share notifications. It shows how to turn them on in your owner console.

## 2.29.1 (2026-10-26)

### Changed

- Sharing a note no longer sends an invite file. Your friends still see the note under "Shared with me".

- On a phone, dialogs are easier to use. The close button and the dialog buttons are bigger and easier to tap. A dialog never gets taller than the screen. When you type in a dialog, its buttons stay above the keyboard. In dark mode, buttons and fields in dialogs have outlines that you can see.

## 2.29.0 (2026-10-26)

### Changed

- On a phone, folder rows and note rows have a "More" button. It opens the same menu as a long press. The menus stay on the screen, and their items are bigger and easier to tap.

### Fixed

- On a phone, the formatting bar now sits directly on top of the keyboard. It follows the keyboard and shows in every keyboard mode.
- Tapping a button on the formatting bar no longer closes the keyboard.

## 2.28.0 (2026-10-25)

### New

- When you share a note, each new person gets a notification. Their Journal shows the note under "Shared with me" at once, or when they next open Journal.

## 2.27.0 (2026-10-25)

### Fixed

- On a phone, you can now open Version history. Tap the "More" button at the top of a note, then "Version history". The list fills the screen, the Restore buttons are bigger, and closing the list no longer opens the keyboard.

## 2.26.1 (2026-10-25)

### Fixed

- The local AI assistant answers again. Before, every step failed with "The reply was not valid JSON" until it ran out of steps. If a model still can't follow the assistant's format, the assistant now stops after two tries and suggests a larger model.
- The local AI assistant no longer repeats the same tool call over and over. If it asks for a search or a note it already has, it is told to use that result, and if it keeps repeating, it is asked for its answer right away instead of running to the step limit.

## 2.26.0 (2026-10-25)

### Changed

- On a phone, the table, image, find and edit-preview buttons are bigger and easier to tap. The tag field and the find fields use bigger text, so iOS does not zoom the page.

- On phones, Settings fills the screen. The section tabs scroll sideways and always show the selected tab in full.

- When you remove a connection, Journal stops notifications from that person on your next sync.

## 2.25.0 (2026-10-25)

### Fixed

- The app now fits the full phone screen. The Settings and Log out buttons no longer hide under the browser toolbar.
- On a phone in landscape, the notch no longer covers the sidebar and note list.
- The Exit Focus button stays below the status bar. It does not show a keyboard shortcut on touch screens.

## 2.24.0 (2026-10-25)

### New

- Settings now has a Diagnostics page. It shows each change that is waiting to sync, and why it has not synced. You can retry a change and copy a report to share. Tap the sync icon, then "Pending items", to open it.

## 2.23.1 (2026-10-24)

### Fixed

- The slash menu on a phone no longer shows Ask AI, Summarize and Rewrite. The assistant is not available on phones.

## 2.23.0 (2026-10-24)

### New

- When a person edits a note that you shared with them, Journal sends you a notification. You get one notification for each note every 15 minutes. Click it to open the note.

### Fixed

- A note that its owner stops sharing with you now goes away from your devices. The app tells you when you open it. A saved invite does not bring the note back.

## 2.22.1 (2026-10-24)

### Changed

- Notifications from your other Homebase apps now show as one quiet notification. Journal notifications do not change. Open Journal to remove the quiet notification.

## 2.22.0 (2026-10-24)

### New

- The assistant can add text to a note that is not open, and it can make a new note. It shows the text in the chat first, and writes it only when you accept.
- Version history keeps the note as it was before the assistant added text.

## 2.21.0 (2026-10-24)

### New

- You can send a test notification in Settings > Notifications. The button shows when notifications are on for this device. All devices with notifications on get the test.

## 2.20.0 (2026-10-24)

### New

- In Settings, Agent access, you can let your browser's AI agent use the notes you granted. This needs a browser with WebMCP.

## 2.19.0 (2026-10-24)

### Changed

- The AI menu in the editor shows its rewrite in the note first. You choose Accept or Reject.
- The /ask and /summarize commands open the assistant. The /rewrite command opens the AI menu for the selected text.

## 2.18.0 (2026-10-24)

### Changed

- The app now looks for notes that your connections share with you. A shared note shows in "Shared with me" within a few minutes. Select the refresh button next to "Shared with me" to look now. A note that is no longer shared with you goes away from the list.

### New

- You can turn on notifications in Settings > Notifications. Then Journal tells you when someone shares a note with you. Click the notification to open the note.

## 2.17.3 (2026-10-24)

### Changed

- When Journal needs a permission, the app tells you which permission and why. You can select "Not now" and grant it later in Settings.

## 2.17.2 (2026-10-24)

### Fixed

- The app uses a newer version of a data-check library that fixes a security problem.

## 2.17.1 (2026-10-24)

### Fixed

- On a phone, you can scroll the What's new list to see older versions.

## 2.17.0 (2026-10-24)

### Changed

- Journal now asks to read your connections and send notifications when you sign in. This lets the app get shared notes faster.

- People you shared notes with before this update now get access to them. The app does this once, with no action from you.

## 2.16.0 (2026-10-24)

### New

- The assistant can change the note that you have open. It shows each change in the note first.
- You choose Accept or Reject for each change. The note stays the same until you accept.
- One undo (Cmd+Z or Ctrl+Z) takes back an accepted change.

## 2.15.3 (2026-10-24)

### Fixed

- When all your notes are in one folder, export and import keep them in that folder.

## 2.15.2 (2026-10-23)

### Fixed

- The narrow sidebar shows all folders in full. A long folder list scrolls. Each folder shows two letters, and a globe marks a shared folder.
- In Agent access settings, the access lists have the same width. The arrow no longer covers the text.

## 2.15.1 (2026-10-23)

### Fixed

- When you export all notes and import the file again, quotes in note titles stay correct.
- Tags with a comma or a quote also stay correct after export and import.

## 2.15.0 (2026-10-23)

### Changed

- When you share a note, the people you share with get access to it. You do not change settings in Homebase first.
- When you stop sharing a note, the app removes access for people who have no other note from you.

## 2.14.0 (2026-10-23)

### Changed

- The assistant now looks things up in your notes. Each answer shows the steps it took.
- You can stop the assistant while it works.
- The assistant has no web search. Your questions stay on your device.

## 2.13.1 (2026-10-23)

### Fixed

- The app shows a shared note under the person who really sent it.
- The app ignores a share invite that names a different person as the sender.

## 2.13.0 (2026-10-23)

### New

- You can import a Notion export. In Notion, export as Markdown & CSV, then import the .zip file in Settings, Data & storage.
- The import keeps page titles, links between pages and images. Notion databases become tables.

## 2.12.0 (2026-10-23)

### New

- You can import an Obsidian vault. Export the vault as a .zip file, then import it in Settings, Data & storage.
- The import keeps links between notes, embedded images, tags and callouts.

### Changed

- Notes without math or code open faster. The app loads math and code highlighting only when a note needs them.
- Before the app downloads an AI model, it shows the download size and what your device needs.
- The app does not start the download until you choose Continue.
- On a device without WebGPU, the app tells you and downloads nothing.
- Settings has two AI model lists: one for writing help and one for the assistant.
- New users get the smaller Qwen 2.5 0.5B model for writing help.
- The app removes Llama 3.2 1B from the list. If you chose it, the app uses Qwen 2.5 0.5B.

### Fixed

- A new note keeps its title when you start to type the text right after the title. Before, the note list sometimes showed it as "Untitled".
- When you share a note with a circle, every member of the circle gets the invite.
- When you revoke a shared note, it leaves the "Shared with me" list of each member.
- Export keeps every note when two notes in one folder have the same title. The second file gets a number, for example "Same (2).md".
- When you revoke a shared note right after a member edits it, the revoke always takes.
- On a new device, a folder that you make during the first sync stays after the sync ends.

## 2.11.8 (2026-10-14)

### Fixed

- On a shared note, dollar amounts such as "$756" now show as text, not as math.

## 2.11.7 (2026-10-14)

### Fixed

- On a shared note, "On this page" marks the last sections when you scroll to the end of the note.

## 2.11.6 (2026-10-14)

### Fixed

- On a shared note, wide blocks no longer run under the "On this page" list.

## 2.11.5 (2026-10-14)

### New

- You can drag an image onto a note to set its cover. Drop it on the cover to replace the cover.

### Changed

- On your public page, each shared folder shows in its own box. The box shows the folder name, the number of notes and a link to open the folder.

### Fixed

- You can move a public note to Trash. Before, Journal showed "Couldn't move note to Trash". AI agents can also move public notes to Trash now.
- You can restore a public note from Trash.

## 2.11.4 (2026-10-13)

### New

- A shared note shows "On this page" next to the text. It lists the sections of the note. Select a section to go to it. You can hide the list.
- On a phone, "On this page" is a list above the text. Open it to see the sections.
- A link to a section of a shared note opens the note at that section.
- A shared folder has its own link preview. It shows the folder name, the number of notes and the author.

### Fixed

- A shared folder's link opens the folder page. Before, the app opened instead of the folder page.

## 2.11.3 (2026-10-13)

### Changed

- When you collapse the sidebar, each folder shows the first letter of its name. A dot shows a shared folder.

### Fixed

- The sidebar opens smoothly. It does not become too wide first.

## 2.11.2 (2026-10-13)

### Fixed

- Links in HTML and React blocks open in a new tab when you click them.

## 2.11.1 (2026-10-13)

### New

- "Share folder" opens a window. It shows the folder link and a preview of the link. You can copy the link there.
- Your public page shows your shared folders and their notes. Notes that you share one by one show below them.
- You can keep a shared note off your public page. Turn off "Show on my public page" in the Share window. People with the link can still open the note. Search engines do not show it.

### Changed

- Journal shares the notes in a folder faster. It shares 4 notes at the same time.

### Fixed

- The menu of a table row or column opens the first time that you put the pointer on it.

## 2.11.0 (2026-10-13)

### New

- You can share a folder. All notes in the folder become public. New notes that you make in the folder are also public.
- When you stop sharing a folder, all notes in it become private again.
- A shared folder has a public page that shows a list of its notes. Select "Folder link" in the folder menu to copy the link.
- You can rename a folder. Right-click the folder and select "Rename Folder".
- You can move a note to a different folder. Right-click the note and select "Move to folder".
- A note that you move into a shared folder becomes public. A note that you move out of a shared folder becomes private.
- When you share a note that links to private notes, Journal shows them. You can make them public too, or continue without them.
- AI agents that use the Journal MCP make public notes when they write in a shared folder.

### Fixed

- Links to other notes work on shared notes. They open the shared page of the linked note.
- A long folder name in the sidebar ends with "…". Put the pointer on the name to see all of it.

## 2.10.0 (2026-10-12)

### New

- You can write your own caption for an image. You can also hide the caption.
- You can crop, rotate and flip an image. The original image stays the same, so you can change or undo the edit later.
- Put two or more images side by side in a gallery. Drop or paste several images at once, or type "/gallery".
- A gallery has four layouts: row, grid, masonry and carousel. Select the layout below the gallery.
- Drag an image onto another image to make a gallery. Drag images in a gallery to change their order.
- To move an image left or right in a gallery, use the arrow buttons on the image.
- On a phone, a gallery shows two images in each row.
- Shared notes show galleries, captions and image edits.
- AI agents that use the Journal MCP can make galleries. They keep the captions, sizes and edits of images.

## 2.9.1 (2026-10-12)

### Changed

- In the emoji and slash menus, you can search with more than one word, for example ":thumbs up" or "/heading 4".
- The emoji and slash menus show the best match first. They also find common words, for example ":lol", "/todo" or "/img".
- The emoji and slash menus close when no item matches your text. Then Enter starts a new line as usual.

## 2.9.0 (2026-10-12)

### New

- An image with a description shows the description under it, in the editor and on shared notes.

### Fixed

- Zen mode has an "Exit Focus" button in the toolbar. You can also press Esc to leave Zen mode.
- Zen mode no longer adds empty space above the toolbar.
- The full-size view of an uploaded image shows the image again.

## 2.8.0 (2026-10-12)

### New

- You can replace an image and keep its place, size and description.
- You can download an image from its toolbar or from the full-size view.
- In the full-size view of an image, you can zoom up to 4 times and drag to move the image. Double-click to go back to the full image.
- Headings 4, 5 and 6 have their own sizes. You can add them from the toolbar on a phone.

### Changed

- The width setting now also applies in Zen mode.
- AI agents that use the Journal MCP make HTML and React blocks that fit a phone screen. The MCP warns them when a block is too wide.

### Fixed

- The size and alignment of an image stay the same in Markdown export and import, for AI agents, and on the shared page.
- On a phone, the shared page shows every image at the full width of the text.
- In Zen mode, you can use the toolbars and menus at the top of the page again.
- The slash, emoji and note-link menus scroll to the selected item when you use the arrow keys.

## 2.7.1 (2026-10-09)

### Changed

- HTML and React blocks no longer have an Expand button.
- In a code block, Select All selects only the code. Press it again to select the whole note.

### Fixed

- Outlines and shadows at the edge of an HTML or React block are no longer cut off.
- Your author page lists all your public notes. "Hide from search engines" now only keeps a note out of search engines.

## 2.7.0 (2026-10-09)

### New

- An HTML or React block can be wide. A wide block uses more of the page and stays centred under the text.
- Each HTML or React block has an Expand button. It shows the block on the full screen. Press Esc to close it.
- React blocks can use d3, three, lodash, mathjs and papaparse. They also have a set of ready UI parts in the Journal style.
- React blocks can use shadows, custom sizes and colours, and layouts that change with the width of the screen.
- Markdown import makes real headings, lists, code blocks and footnotes. It also imports the images in a zip file.
- AI agents that use the Journal MCP can read a guide to all the blocks a note can have.
- AI agents can change one block of a note, for example one table cell or the text of a callout.
- AI agents can add links to other notes and link preview cards.
- AI agents can put images in the body of a note.

### Fixed

- Images in a note show in full. Before, the bottom of an image was cut off.
- The note title updates when the title changes in a different place.
- The Move to Trash dialog no longer says that you cannot undo the action. You can restore the note from Trash.
- After you change the page layout, the editor no longer adds an empty line.
- A shared note shows its newest text and cover to readers who open it again.

## 2.6.0 (2026-10-09)

### New

- Each author has a public page that lists their public notes. It also has a sitemap, so search engines can find the notes.
- Notes that you hide from search engines are not on this page.
- On a public note, "More notes" opens the page of the author.
- A note can have a second cover for dark mode. Open the cover's "Dark mode" menu to add it.
- Links to your public notes show a designed preview card with the title, a short excerpt and your name.
- You can add footnotes from the slash menu. Footnotes show on the share page and in Markdown export.
- Readers of a shared note can tick its checkboxes and open its toggles. Their changes stay on their device.
- AI agents that use the Journal MCP can update a note and move a note to Trash.
- AI agents that use the Journal MCP can set or remove a note's cover, also for dark mode.

### Changed

- Search engines can show your public notes. You can hide a note from search engines in the share dialog.
- Long note titles wrap onto up to three lines.

### Fixed

- In dark mode, "Reposition" moves the dark mode cover.
- The note list shows the first words of a note, not code from its blocks.
- Contact pictures load again.
- Settings → Account shows "changes waiting to sync" when changes wait to sync.
- On a phone, the close button in Settings does not cover the section tabs.

## 2.5.2 (2026-10-07)

### New

- You can log in to the Journal MCP on a computer without a browser, for example over SSH. Run `journal-mcp login --no-browser`, approve in a browser on another device, and paste the code.

## 2.5.1 (2026-10-06)

### Changed

- On a public note, readers do not see the source of HTML and React blocks.

## 2.5.0 (2026-10-06)

### New

- A React code block can show charts and icons. They work offline.
- The styles of a React code block use the colours and font of your light or dark theme.
- An HTML or React code block can save its state in the note. The state syncs to your other devices.
- On a public note, readers see the saved state of a block. Their changes are not saved.

### Changed

- The app opens faster.
- Shared notes open faster.

### Fixed

- On a new device, a note that changed during the first sync goes to its correct folder.
- A cover image upload does not fail when you edit the note at the same time.
- After you delete an image and add a new one, the note does not show the old image.
- If an image upload fails, the app tries again without a new edit.

## 2.4.0 (2026-10-06)

### New

- After an update, the app shows what is new in that version.
- In Settings, About, you can see what changed in recent versions.

## 2.3.1 (2026-10-06)

### New

- You can add a cover image to a note. You can change, move or remove it.
- A public note shows its cover image on the share page and in link previews.
- Code blocks can show Mermaid diagrams, SVG images and HTML pages.
- The editor has toggle blocks and callout blocks.
- When you paste a link, the editor shows a card with the title, description and image of the page.
- The app keeps older versions of a note. You can restore an older version.
- You can delete a tag from all notes. Use the tag menu in the sidebar.
- You can collapse the Folders and Tags sections in the sidebar. The app keeps this setting.
- You can turn the header row of a table on or off. You can delete a table.
- In Settings, Appearance, you can select the editor font and the page width.
- A reader of a shared note can save a copy to their own Journal.
- The share dialog shows the link preview. You can write a description and stop search engines from showing the note.

### Changed

- New tables have no header row. Table columns fit their content.
- The share dialog uses two columns on a computer and the full screen on a phone.
- The share page has a wider column, a header and a footer.
- Settings show the real storage use, the sync status and the app version.
- Cover images are sharp on high-resolution screens.
- The note list and sync are faster when you have many notes.

### Fixed

- Sync does not mark a note as saved before it sends all of your changes.
- "Make public" and "Make private" do not replace your latest changes with an older copy.
- The app removes the location (GPS) data from a cover image before it uploads the image.
- If a note does not download during sync, the app tries again. Before, the app could lose the note.
- After an update, the app does not show an empty page.
