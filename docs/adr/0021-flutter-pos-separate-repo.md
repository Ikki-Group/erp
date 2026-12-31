# ADR-0021: Flutter POS App in a Separate Repository

**Status:** Accepted
**Date:** 2026-12-31
**Depends on:** ADR-0003 (money precision), ADR-0017 (why the web POS cannot sell offline). Companion ADRs: ADR-0022 (offline provisional money), ADR-0023 (sync protocol).
**Scope:** the POS tablet app (`ikki-pos`, cloned at `mobile/`) and how the ERP repo relates to it.

## Context

The web POS needs a live server round-trip for every order (ADR-0017), so a Store cannot sell when its internet drops. The owner wants a cashier app on cheap generic Android tablets that keeps selling offline, uses few resources and syncs with the ERP when the connection returns. AI agents and the owner maintain it, so the domain context (`CONTEXT.md`, ADRs, server code) must stay at hand while working on the app.

## Decision

### 1. Flutter, Android tablets only

- The app is Flutter (Dart). Production target is Android tablets only, `minSdk 26` (Android 8.0); release builds are `android-arm64` only.
- iOS (iPad Simulator) is a development target only. Debug builds force `TargetPlatform.android` so scrolling, transitions and fonts match the tablet; Roboto is bundled as an asset (no runtime font download).
- Identity: repo `ikki-pos`, Flutter org `id.ikki`, Android applicationId `id.ikki.pos`, Dart package `ikki_pos`. The applicationId is permanent once a build is installed on tablets.

### 2. A separate git repository cloned at `mobile/`

- The app has its own repo, `AGENTS.md`, `WORKLOG.md`, `mise.toml` and CI (`flutter analyze`, `flutter test`). It is cloned at the ERP root as `mobile/`; the ERP repo ignores `/mobile/` (git, oxlint, oxfmt, knip). Git commands run inside `mobile/` act on that repo.
- ADRs that govern the server–app contract (this one, ADR-0022, ADR-0023) live in the ERP repo. App-internal rules live in `mobile/AGENTS.md`.
- ERP worktrees do not contain `mobile/`; app work happens in the clone or that repo's own worktrees.

### 3. App stack

- State: Riverpod without code generation. Navigation: plain `Navigator` under one top-level state switch (unpaired → pairing, locked → PIN, no open shift → shift open, else POS).
- Local database: SQLite through Drift (typed tables, migrations, reactive queries). Money is stored as numeric strings (ADR-0022).
- API client: generated with `swagger_parser` from a copy of the server's OpenAPI spec committed at `mobile/openapi/ikki.json` (refreshed by a script from `/openapi/json`), filtered to the device and sync tags, output committed. Builds never need a running server. If the generator cannot handle the spec, a small hand-written client over `package:http`, typed from the same spec, replaces it.
- Theme tokens are derived from the ERP `DESIGN.md`.

### 4. Hardware behind one interface

- `Hardware` (print receipt, kick drawer, kiosk on/off, kiosk state, test print) has a `FakeHardware` (in memory; iOS and tests, with a "Fake (simulator)" printer that previews text) and an `AndroidHardware`.
- `AndroidHardware` talks to Kotlin in `MainActivity` over one `MethodChannel('id.ikki.pos/hardware')`: Bluetooth SPP, USB printer-class bulk transfer, Android lock task for kiosk. LAN printing is a plain `dart:io` socket.
- Receipts are ESC/POS bytes from a small pure-Dart encoder; the drawer opens through the printer (`ESC p 0 25 250`). No vendor SDK and no printing plugin: tablets are generic, printers are external.
- Each print call names its printer (the tablet's saved printer settings: connection, Bluetooth MAC / USB `vendorId:productId` / LAN host and port, default 9100, paper width), and `Hardware` also lists paired Bluetooth and attached USB printers for the setup screen. Failures surface as one error type with a message for the cashier.
- Paper: 58 mm (32 characters, the default) or 80 mm (48 characters). The receipt prints ASCII only (the printer's default code page); other characters print as `?`. Amounts are the stored strings with dot thousands separators, never through `double` (ADR-0003, ADR-0022).
- A receipt prints only after the order's local transaction committed. A printer failure leaves the order saved and shows the error with Retry; a retry prints the original receipt. Reprints from order history are marked `COPY` and never open the drawer.
- The drawer opens, in the same print job, only when one of the order's payments was made with a method of type `cash` (the type stored with the payment, the same rule as the shift's expected cash).
- Kiosk mode is turned on or off only by a user holding `device.kiosk` (ADR-0023 §1); there is no manager-PIN override, because a manager can unlock the tablet as themselves. Without device-owner provisioning, Android treats `startLockTask` as screen pinning and asks to confirm it; the state is read back from Android (`lockTaskModeState`), and kiosk mode is not restored after a restart.

## Alternatives Considered

- **Expo / React Native (same language as the ERP).** Rejected: heavier on low-end tablets; the owner accepted a second language for lower resource use.
- **A web app or PWA on the tablet.** Rejected: weak offline storage guarantees, no Bluetooth/USB printing or lock task without native code.
- **The app inside the ERP monorepo (`apps/mobile`).** Rejected: a Flutter toolchain in the Bun workspace, mixed CI and checks. A separate repo cloned in place keeps the domain context reachable without coupling the toolchains.
- **Hand-written API client only.** Kept only as the fallback: a generated client follows server changes with one refresh.
- **Printing plugins or vendor SDKs.** Rejected: tied to one vendor or unmaintained; the ESC/POS subset needed is small and unit-testable.

## Consequences

- **Easier:** low resource use; the app runs and is tested on the iOS simulator and in unit tests without hardware; the server contract is versioned by a committed spec.
- **Harder:** two languages and two CI pipelines; the Kotlin channel and on-device printing and kiosk behavior are only verifiable on a real Android tablet.
- **Constraint:** the server–app contract changes in the ERP repo first (ADR, OpenAPI), then the app refreshes its spec copy. The ERP checks never cover `mobile/`.
