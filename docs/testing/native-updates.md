# Native update verification

The app checks once at process startup. The toolbar and Retry action use the same native updater. Additional document windows and file drops do not check. No update state offers a manual download link. The signed ZIP is staged by Squirrel.Mac; Restart & Install saves or discards notes with the user's consent, replaces the app and relaunches it.

## Automated verification

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run package`. Tests cover retry, concurrent checks, stale state, architecture selection, no download links, launch triggers, save acknowledgements and release metadata.

## Packaged acceptance gate — not yet performed

Unit tests do not prove native replacement or relaunch. Before shipping:

1. Build two successive signed and notarized versions with the same bundle ID and signing identity, using an isolated test feed and app installation. Do not publish test versions to the production latest feed.
2. Install A in a writable Applications location. Publish B to the test feed. Launch A and verify automatic downloading without a browser, then Restart & Install. Verify the relaunched process runs B and its check reports up to date.
3. Repeat with A already open before B becomes available: click the toolbar icon and verify the same flow. Open another document while downloading and verify consistent state without another request.
4. Test multiple dirty windows, untitled notes and Save As, Save/Don't Save/Cancel, save failure and renderer non-response. Cancel must leave all windows open and the staged update ready. No failed save may close its note.
5. Test offline/retry, interrupted download, invalid or missing feed, wrong architecture and a read-only DMG launch. Confirm a recoverable error, no false completion and no Download link.
6. Record versions, architecture, bundle ID, signing team, feed URLs, app location, logs and observed relaunch. Validate every architecture claimed as supported.
7. Check compatibility from the currently shipped client. If its updater cannot install the fixed client, document a one-time out-of-app upgrade; never add a manual download action back to the app.

Production publication is separate from verification. `npm run release -- "Release notes"` uses `electron-mac-release` to run the configured checks and build, package with bundle ID `com.electron.m-note`, sign and notarize the app, verify its signature, staple and Gatekeeper assessment, then upload the ZIP and nested architecture feed to a draft before publishing. Keep the existing signing team (`G569HDEERH`) for updates to installed copies. The shared command requires a clean working tree and refuses to overwrite an existing public version. It does not perform the former custom ZIP-content, signing-team, or upload-download checks. Legacy feeds are no longer generated; Electron fuses use their defaults.
