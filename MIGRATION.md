# Migration notes

Source: legacy project 7c5fb37f-61a7-43e4-9f21-fd473f02937d, revision 53aac26b0bae900e10e0427a6a2080550812b109 (main).
Runtime preserved: Expo ~54.0.1 (resolved 54.0.38), React Native 0.81.4. No upgrades.

## Package manager
- No lockfile or package-manager version was recorded. Bun 1.3.14 was chosen and pinned (`packageManager`), and `bun.lock` was written. This is not the recovered original graph. Floating `^` ranges resolved to current versions at install time.
- `backend/` still carries its own bun.lock and package-lock.json, untouched.

## Preview prerequisites added
- expo-dev-client 6.0.21 and @expo/fingerprint 0.15.5, the versions in Expo 54's bundledNativeModules.json.
- `expo install --check` reports drift (datetimepicker, gesture-handler, safe-area-context, webview, react-native 0.81.5). Not fixed, because the migration forbids it.

## Builds
- iOS debug build xcb_ebadab7fb47c45e88cb456ddbd1c0cd0: succeeded.
- Android debug build anb_7ccd1a17a2674f410422a69ed0f2064e3085cbd785f34cee0ac78f92e59f02f1: succeeded.
- Simulator interaction: NOT verified. No simulator was leased to the check agent. Metro logs show the bundle served and the app redirecting to /auth with no user. The "Launch confirmation" section is deliberately not written.

## Starter leftovers
- No "Welcome to Newly" or com.placeholder identifiers were found in app/ or app.json. No ios/ or android/ directories exist.
- Unreferenced images (11 files) in assets/images were left in place (8.2 MB total, well under the limit).

## Service bindings
- Specular (dev) service listed in the manifest; app.json backendUrl still points to the legacy URL. Not touched. Backend data was not migrated. Env values (AIRTABLE_API_KEY, DATABASE_URL, ...) were not exported and are not bound.
- Web was not tested.
