# Thundermail add-on localization — design & decisions

Status: string migration done and the English approved by the l10n team; the translation pipeline is in review, then Pontoon, translations and QA. See [Status](#status-2026-12-11). Last updated 2026-12-11.
Scope: Fluent-based localization for the Thundermail add-on and the send.tb.pro web app, translated via a dedicated Pontoon project, following the Mozilla VPN extension's repo/submodule model.
Tracking: epic #1086 (sub-issues) + milestone "Thundermail add-on localization".

## Summary

All user-facing strings move into Fluent (`.ftl`) files. English (`en-US`) lives in this repo and is always bundled as the fallback; a bot syncs it to the translation repo, [`thunderbird/thundermail-add-on-l10n`](https://github.com/thunderbird/thundermail-add-on-l10n), that Pontoon reads and writes. Translations come back into the app through a git submodule pinned per release. The add-on's manifest strings (`_locales/*/messages.json`) are generated from the `.ftl` at build time, so translators only ever see Fluent. Launch locales: de, fr, it, ja, seeded through Pontoon's pretranslation upload; anything missing falls back to English per message.

## Status (2026-12-11)

**Done.**
- The runtime (#1386: #1394, #1402) and the add-on shell (#1089: #1402, #1403).
- The whole string migration (#1088: #1404, #1412, #1414, #1432; merged by 2026-12-01). en-US has 406 `send.ftl` + 13 `addon.ftl` messages and 7 brand terms in `brands.ftl`.
- The l10n team's review of that English, on [thundermail-add-on-l10n#3](https://github.com/thunderbird/thundermail-add-on-l10n/pull/3). It took two rounds of fixes (#1451, #1460) and was approved on 2026-12-09, which clears the way for the Pontoon project.

**Next, in order.**
1. Review and merge #1436 (closes #1090): translations submodule, ship-list, release guards, en-US sync workflow, Fluent lint and authoring guide. Before the next add-on release after it merges, decide how to handle German: #1436 replaces the in-repo German with the l10n repo's 80-message sample, so German shows mostly English until #1468.
2. Turn on the en-US sync bot (#1466).
3. Pontoon project: the l10n team sets it up through their Jira ticket, together with the announcement to localizers (#1387). Pontoon's write access to the l10n repo's `main` is #1467. Review [thundermail-add-on-l10n#6](https://github.com/thunderbird/thundermail-add-on-l10n/pull/6), which removes de/fr/it/ja there until the pretranslations arrive.
4. Machine translations for de, fr, it and ja, produced outside the l10n repo and uploaded by the l10n team as Pontoon pretranslations (#1091).
5. Ship the reviewed translations: move the pin and add the locales to `SHIPPED_LOCALES` (#1468).
6. QA across the four locales (#1092), with localizer testing (#1469). Release builds also need #1388 (Taskcluster checkout and cache digest).

**Can run at any time.** Server error reason codes (#1390). Follow-ups:
- #1461: the footer's copyright line is still in vue-i18n, not Fluent.
- #1449: Fluent attributes in `t()`.
- #1470: a download progress branch matches English text.
- Lint: #1448 (vendored config parity), #1450 (attribute references) and #1452 (moz-fluent-linter 0.5, not before 2026-12-14, together with [thundermail-add-on-l10n#5](https://github.com/thunderbird/thundermail-add-on-l10n/pull/5)).

**Not yet done for #1386:** the add-on running in German inside a Thunderbird build. That check can be folded into #1092.

## Goals / non-goals

Goals (from the project brief):
- Add-on fully translated when shipped in Thunderbird Desktop; strings in Pontoon for community contribution.
- The same strings serve the web app (shared UI decision).
- Failure modes designed out: empty strings, broken English fallback, harder local development.

Non-goals / out of scope:
- Building a new translation mechanism, adopting a new translation tool beyond Fluent (leadership-mandated), or using a 3rd-party translation platform/vendor (the Claude MT flow is leadership-approved).
- `@thunderbirdops/services-ui` strings (see Known gaps).
- Translating pages the add-on links to outside send-frontend (e.g. accounts dashboard).
- Locale parity with Thunderbird Desktop (~60 locales); future work.

## Decisions

| Topic | Decision |
|---|---|
| Format | **Fluent (`.ftl`)** for all translatable strings — hard requirement from leadership, confirmed by desktop (2026-11-04: "the general push is to move to Fluent"). WebExtension `messages.json` survives only as a build artifact for the manifest. |
| Scope | **Shared UI: add-on and the send.tb.pro web app.** All of send-frontend (~435 strings) plus the add-on shell. |
| English source | **Authored in this repo**, always bundled as fallback; bot-synced to the l10n repo. Pontoon doesn't care who commits English there; the l10n team may keep a review gate on sync PRs. |
| Translations in | Git **submodule**, **manually pinned per release** (desktop's model, 2026-11-04). No auto-bump bot — removes the VPN's silently-stalled-bot failure mode. |
| Missing translations | **Fall back to English per message.** Ship every locale regardless of completion. Empty strings must never render. |
| Machine translation | First pass for de, fr, ja, it via **Claude**, made only once `en-US` is final. The prompt has the model analyse the locale's terminology, style conventions and tone first, from its Pontoon translation memory (`https://pontoon.mozilla.org/translation-memory/<locale>.all-projects.tmx`) and terminology (`https://pontoon.mozilla.org/terminology/<locale>.tbx`) plus the locale's style guide (validated: placeholders, brand terms, native-speaker spot check). **Handed to the l10n team, who upload them through Pontoon's [pretranslation API](https://pontoon.mozilla.org/docs/dev/api/#post-apiv2uploadpretranslations); never committed to the l10n repo** (l10n team, 2026-11-16, repeated on 2026-12-07 with the request to remove the committed files, thundermail-add-on-l10n#6): the files are produced outside the repo, strings arrive marked as machine-translated, localizers review them, and they still reach the repo and the product. The locales are told before the upload. |
| Server-originated strings | **The server sends reason codes, never user-facing prose.** tRPC errors carry a stable `reason` (e.g. `auth.invalid-credentials`, `user.exists`, `keys.reset-failed`); the client maps it to a Fluent message through one helper, with a generic fallback. The client update gate (PR #1346) ships as designed, with its copy from server config; moving it to a reason enum plus `.ftl` copy is part of the server-strings work later, with a compatibility shim for clients that still expect text. `message` stays English for logs and Sentry and is never rendered. Reason codes live with the shared tRPC types so both sides compile against one list. Rationale: the backend has no locale machinery and cannot see Thunderbird's UI language; copy in two places breaks the single source of truth; the add-on must be able to re-render after a locale change. |
| Tracking | Epic **#1086** (revamped 2026-11-06) with sub-issues #1386–#1388, #1088–#1092, #1390 and the follow-ups listed under Status, grouped in the "Thundermail add-on localization" milestone; #302 closed as duplicate. #1087/PR #1093 (vue-i18n foundation) is superseded; the host's `vue-i18n` dependency is removed once Fluent is in (services-ui 2.0.1 no longer needs it, see Runtime design). |
| Staffing & start | **2 engineers, staggered support rotation; work starts immediately** (phases 1–2 have no external dependency). Constraints: 2-week end-of-year shutdown + 2 PTO-limited weeks, placed on wait/tail phases. |
| Delivery | **Desktop uplifts the translation-only add-on update within a week of landing (incl. ESR)**; users get it at the next point/monthly release after the uplift. Condition: the uplifted payload stays translation-only. |
| services-ui strings | Out of scope; known gap (#1389). |
| Locale coverage | **Launch scope is de, fr, it, ja + `en-US`.** The project is open to any locale Pontoon's community picks up; per-message English fallback makes partial locales safe to ship. Parity with Thunderbird's ~60 locales is future work, not a launch requirement. |
| Why not comm-central's own l10n | A component vendored into comm-central could use `mail/locales` Fluent and inherit all ~60 Thunderbird locales for free. Rejected because the same UI ships at send.tb.pro, which comm-central cannot serve; the dedicated Pontoon project keeps one corpus for both. If parity is ever required, the design extends to a hybrid — `.ftl` source stays here, the add-on build also emits into comm-central's l10n tree, Pontoon serves the web — without changing the runtime or the string migration. Future work under #1086. |

## Open items (snapshot, 2026-11-24)

Kept as the record of what was open then; [Status](#status-2026-12-11) is current. Since then, #1402 settled the `_locales` folder names (hyphens become underscores and `en-US` becomes `en` at build time), the English sync model was agreed on 2026-11-16 (the bot opens PRs touching only `en-US/`; #1090), and the English review passed on 2026-12-09.

| Item | Status |
|---|---|
| Pontoon project + l10n repo creation (#1387) | Repo **created 2026-11-16**: `thunderbird/thundermail-add-on-l10n` (Fluent, `en-US` reference, hyphenated locale folders, `moz-fluent-linter` on `en-US`; `mozilla-pontoon` invited with write). Structure follows the Relay add-on l10n repo; deviation from the VPN model: bot-synced English. Pontoon project and push allowlist for the bot still pending on the l10n team. |
| English sync model sign-off (bot-authored English in the l10n repo, optional review gate) | With the l10n team via desktop, part of #1387. |
| **Pontoon approval gate — complete `en-US` review by the Mozilla l10n point of contact** | The point of contact reviews the full English corpus on [thundermail-add-on-l10n#3](https://github.com/thunderbird/thundermail-add-on-l10n/pull/3) before the Pontoon project is approved. That PR is updated **once, after the last #1088 batch merges** (not per batch), from `main`'s `en-US/{brands,send,addon}.ftl`, linted with `moz-fluent-linter`. Until then it is a draft holding the 2026-11-17 snapshot. Their approval unblocks the Pontoon project and the bot push allowlist (#1090, #1387). Sequence recorded in #1088. |
| Taskcluster release checkout: does it init git submodules? (#1388) | Desktop item. If not: the release XPI silently builds English-only; mitigated by a hard build guard either way. |
| ~~How MT files enter Pontoon~~ **Decided 2026-11-16:** pretranslation upload (see Decisions). | Closed. |
| `_locales/<locale>` folder names: the WebExtension convention is underscore (`pt_BR`); the hyphen claim below is unverified. The German proof does not exercise this (`de` has no region). | Test `pt-BR` vs `pt_BR` in the week-1 slice (#1386), or generate underscore names in the build step. |

## Architecture

### String flow, end to end

```
dev writes en-US .ftl in this repo ──(merge to main)──▶ sync bot PRs en-US ──▶ thunderbird/thundermail-add-on-l10n
                                                                                      ▲            │
                                                                            Pontoon reads en-US    │ Pontoon commits translations
                                                                                      └────────────┘
this repo ◀──(git submodule, manually pinned per release)── l10n repo
   │
   ├─ web build: .ftl bundled (en-US static, other locales lazy) ──▶ send.tb.pro
   └─ addon build: .ftl bundled + _locales/<locale>/messages.json GENERATED from .ftl
          ──▶ thundermail.xpi ──▶ vendored into comm-central (jar.mn packages extension/**) ──▶ messenger.jar ──▶ users
```

### File layout

- English source (this repo): `packages/send/frontend/src/l10n/locales/en-US/{addon,brands,send}.ftl`
  - `addon.ftl`: add-on shell (app menu, experiment strings) + the manifest-source messages (name, description, cloud-file name).
  - `brands.ftl`: the brand terms (`-send-brand`, `-thundermail-brand`, …) both other files use.
  - `send.ftl`: shared Send UI. May split by area (`send-upload.ftl`, …) if parallel migration batches cause merge conflicts.
- Translations (submodule, #1090): `packages/send/frontend/src/l10n/locales/translations/` → `thundermail-add-on-l10n`, read as `<locale>/{addon,brands,send}.ftl` — inside the frontend package so the web Docker image (`deploy.dockerfile` copies `packages/send/frontend/src`) gets it without an extra `COPY`. A submodule cannot share a directory with tracked files, and `en-US` (source of truth) plus the generated `en-XA` stay in this repo beside it, hence the `translations/` subfolder; the l10n repo's own `en-US/` is ignored by the loader. Locale folders use hyphenated BCP-47 (`de`, `pt-BR`); the add-on's `_locales` folders are generated with underscores at build time. Only locales listed in `src/l10n/shipped.mjs` (`SHIPPED_LOCALES`, `de` at first) are loaded and packaged; the submodule may hold more, such as machine pretranslations awaiting review. **Adding a locale to the product = one line there (plus its file paths in `sources.ts`, test-enforced) + a pin bump, after the l10n team approves it.** In #1090 the hand-written German that proved the pipeline left this repo. Reviewed German reaches the l10n repo through Pontoon; until it does, the pin stays put and shipped German is the l10n repo's 80-message sample. A frozen copy stays in `src/l10n/test-fixtures/de/` for unit tests only. The sync bot pushes `en-US/**` only. Authoring rules: [`../l10n-string-authoring.md`](../l10n-string-authoring.md).
- The submodule's `.github/` is never copied into build output (VPN learned this the hard way: Firefox treats it as a broken locale).

### Runtime design

Library: `@fluent/bundle` + `@fluent/langneg` (Mozilla-maintained) behind a small composable in `packages/send/frontend/src/l10n/`, chosen over `fluent-vue` on 2026-11-09 (reasons in #1386).

- **Locale detection:** add-on surfaces use `browser.i18n.getUILanguage()` (Thunderbird's UI language, including quirks like `ja-JP-mac`); web uses `navigator.languages`. Both run through `negotiateLanguages(requested, available, { defaultLocale: 'en-US' })`, producing a fallback chain like `['de', 'en-US']`.
- **Loading:** `en-US` is statically imported (always in the bundle — the fallback can never be absent). Other locales load lazily via Vite dynamic import (`?raw`), keeping the web bundle small; in the add-on these resolve from the packaged extension files.
- **Resolution:** try bundles in chain order; a missing message, empty pattern, or format error falls through to the next bundle, ending at `en-US`. If even `en-US` lacks the ID: return the ID and report (console in dev, Sentry in prod). An empty string is treated as missing — it can never render.
- **Outside components:** the l10n module exports a plain `t(id, args)` not bound to Vue, used by `lib/messages.ts`, `lib/errorMessages.ts`, Pinia stores, and `packages/addon/src/background.ts`/`menu.ts` (which drops `browser.i18n.getMessage` in favor of the same module, so shell and UI share one system).
- **services-ui:** since services-ui 2.0.1 (#351) `StandardFooter` carries its own i18n instance and no longer needs vue-i18n in the host. No shim is required. The host still sets up `vue-i18n` (`src/composables/i18n.ts`) for one string, the footer's copyright line (`footer.copywrite` in `src/locales/en.json`), so that line isn't in Fluent yet (#1461). services-ui itself still depends on `vue-i18n@11.4.9` exactly, so the scoped `services-ui>vue-i18n` / `>@intlify/core-base` overrides in `pnpm-workspace.yaml` **stay** until services-ui releases with a range (they are what lifts its copy to the patched version — see the override's own removal note). services-ui's own locale choice (`localStorage` / `navigator.language`) may still disagree with Thunderbird's UI language — tracked in #1389.
- **Server-originated text:** every error the client can show carries a `reason` — a flat, dotted, kebab-case string, *domain.event*: `auth.invalid-credentials`, `auth.session-expired`, `user.exists`, `user.not-found`, `keys.reset-failed`, `storage.quota-exceeded`, `storage.default-folder-unavailable`, `share.recipient-create-failed`, `client.update-required`. The list is a `const` object in a new workspace package `packages/shared` (`src/errorReasons.ts`) — the package does not exist yet; creating it and registering it in `pnpm-workspace.yaml` plus both tsconfigs is part of step 4b — imported by both sides. The backend attaches it through a tRPC `errorFormatter` on `data.reason` (none exists yet), so every procedure gets it for free; the two REST error bodies return `{ reason }` the same way. tRPC's own `code` (`UNAUTHORIZED`, `NOT_FOUND`, …) is unchanged and keeps driving redirects and retries; `reason` only drives copy. `message` stays English for logs and Sentry and is never rendered.
  The Fluent ID is derived mechanically — `send-error-` + reason with `.` → `-` (`send-error-auth-invalid-credentials`); `errorToFluentId(error)` returns it or `send-error-unknown`. The render sites that print `error.message` today (`LoginForm`, `RegisterForm`, `ErrorBoundary`, `FolderView`, `PostLoginPage`, `AddonAuthPage`, `CreateAccessLink`, `DragAndDropUpload`) call it instead. A unit test asserts every entry in `errorReasons.ts` has an `en-US` message, so a reason without copy fails CI.
  Rejected: reusing tRPC `code` plus a `detail` enum (two fields to agree on; codes like `FORBIDDEN` cover unrelated situations); free-text server messages selected by `Accept-Language` (no locale machinery server-side, cannot see Thunderbird's UI language, copy in two places).
- **Which locale source where:** the compose popup and management page are extension pages where both `browser.i18n.getUILanguage()` and `navigator.languages` exist and can disagree; add-on surfaces always use `getUILanguage()`.
- **Side effects of locale:** set `<html lang>` after negotiation; dynamically import the matching dayjs locale.
- **Brand terms:** Fluent terms in `brands.ftl` (see Conventions); they stay in English unless a term's comment says otherwise.

### Build & release changes

- `packages/addon/scripts/build.sh` runs `scripts/gen-locales.mjs` (#1402), which writes `public/_locales/<folder>/messages.json` (gitignored) from each locale's `addon-*` messages and fails if `en-US` lacks a key the manifest uses; the build then copies it into `dist/`. comm-central needs no change — `jar.mn` already globs `extension/**`.
- The `en-XA` pseudo-locale is generated by `packages/send/frontend/scripts/gen-pseudo-locale.mjs` in `pnpm dev` (frontend and add-on) and before unit tests; it is gitignored, excluded from production builds and never enters the l10n repo.
- **Release guard:** production/system builds fail hard if the submodule is missing or empty ("silently English-only" becomes "loudly broken"). Dev builds run English-only without the submodule — local dev, unit tests, and e2e don't need it.
- **Checkouts that produce artifacts must init the submodule.** No workflow in `.github/workflows` passes `submodules: true` today; `publish-images.yml` (prod web image), `merge.yml` and the e2e image builds all need it, as does the Taskcluster checkout (3b). With the guard in place, a forgotten flag fails the build instead of shipping English.
- **Tooling ignores:** the submodule sits under `packages/send/frontend/src/`, inside the eslint/prettier/vitest/tsc roots; it is excluded explicitly so translators' files are never linted or type-checked here.
- **Sync bot:** GitHub Action on merges to `main` touching `en-US/*.ftl` opens a PR against the l10n repo (#1436). The l10n repo is in our org, so the credential is ours: `L10N_SYNC_TOKEN`, scoped to that repo and stored in the `l10n-sync` environment limited to `main` (#1466).
- **Staleness check:** CI warns when the pinned submodule SHA is older than the l10n repo's `main`; pinning is a release-checklist item.
- CI linting (both repos' conventions): Fluent syntax, placeholder/term mismatches vs `en-US`, missing/unused/empty messages, typography rules the l10n team enforces (so their review doesn't bounce our syncs).

### Conventions

- Message IDs: Fluent kebab-case, prefixed by surface (`send-upload-expiration-never`, `addon-menu-sign-out`).
- A translator comment (`#`) is added only where the ID and the text leave something open: what a placeable holds, where the text appears when that is ambiguous, grammatical role (verb vs noun), or the UI state it belongs to. Placeholders use meaningful names (`{ $fileName }`).
- Plurals use `$count` selectors. UI state (shown/hidden, copy/copied, idle/deleting) is **not** a selector: it gets one message per state and the component picks the ID (`send-upload-password-show` / `-hide`). Adjectives and labels shared by different nouns get one message per noun (`send-files-file-created` / `send-files-folder-created`).
- One plural per message: a second count is a plain number (“Uploaded { $count } files (failed: { $failed })”), or the text is split into separate messages.
- Arrows and other directional decoration come from CSS, not the string, so right-to-left locales can flip them; an arrow that has to stay in the text (a menu path such as “Settings → Privacy & Security”) gets a translator note.
- No message references (`{ other-message }`) inside a message: write the text out, and quote a button label literally (“Retry”) with a comment naming the button's ID.
- Brand names are terms, defined once in `brands.ftl`: `{ -send-brand }` (“Thunderbird Send”), `{ -send-brand-short }` (“Send”), `{ -thundermail-brand }`, `{ -thunderbird-brand }`, `{ -mozilla-account-brand }` (“Mozilla account”), `{ -appointment-brand }`, and the company's legal name `{ -company-name }` (“Thunderbird Technologies Corporation”). A locale's own `brands.ftl` wins; a term it leaves out falls back to the English one, so a partial translation never shows a raw `{ -term }`. Sizes are formatted in the active locale (`formatSize`) before they reach a placeable.
- **Markup inside a sentence** stays in one message as inline markup: `<strong>…</strong>`, `<em>`, `<br>`, and links as `<a data-l10n-name="register">register</a>`. Components render such a message with `<L10nHtml id="…" :args :links>` (`src/l10n/L10nHtml.ts`), a DOM overlay with an allowlist: the translation supplies the text and the tags above; every attribute, `href` and listener comes from the template's `links` entry for that `data-l10n-name`; any other element, and a link the template does not provide, renders as plain text; string arguments are escaped before formatting. Never pass translated text to `v-html`.
- Reason codes are stable identifiers like Fluent IDs: never reworded, only added or deprecated.
- **When a message's meaning changes, its ID changes** (rename or `-v2`); editing the English in place leaves stale translations of the old meaning live until someone notices. Lint cannot catch this — it is a review rule.
- Attributes (`aria-label`, `title`, `alt`, `placeholder`) are separate messages with a role suffix (`send-upload-password-placeholder`). `t()` renders only a message's value, so Fluent attributes would never show. Attribute support is tracked in #1449.
- `<html dir>` follows the negotiated locale alongside `<html lang>`; no RTL launch locale, but Pontoon will attract them.

## Testing strategy

| Layer | What it covers |
|---|---|
| Unit | Negotiation (incl. `ja-JP-mac` → `ja`, `es-AR` → `es-ES`/`en-US`), full fallback chain, empty-equals-missing, outside-component `t()`, manifest `messages.json` generation. |
| CI lint | Syntax, placeholders, missing/unused/empty messages, typography. |
| Pseudo-locale | `en-XA`, generated from `en-US` by `gen-pseudo-locale.mjs` when the dev server starts and before unit tests (accented, ~35 % stretched, bracketed — `[Ƥŕöƒîļé···]`), selectable with `?locale=en-XA` in dev builds and the e2e build. **Phase 1 (`packages/send/e2e/tests/dev/l10n-pseudo.spec.ts`):** one e2e smoke spec runs the web app in `en-XA` (login and register forms, 404 page, key backup, files with the user menu open, share panel) and fails on (a) any literal from a denylist of the ~20 most common hardcoded English words, brand terms excepted — catches un-migrated strings — and (b) horizontal overflow (`scrollWidth > clientWidth`). The compose popup and management page are add-on pages and aren't covered. No screenshots, no baseline images. **Later, optional:** Playwright `toHaveScreenshot` for 4–6 key screens once the migration settles (none exist in the repo today); not in the estimate. |
| e2e | Unchanged — runs in English; selectors are mostly test-ID based (116 vs 49 text selectors), so migration impact is low. 10 of 58 unit test files assert English text and need touch-ups. |
| Manual, per release | 4 locales × surfaces: app menu, compose popup, options/management page, manifest strings in TB preferences; plus the web app. German for length, Japanese for line-breaking and `ja-JP-mac`. Verified in a comm-central build (`sync-to-builtin.sh` → `mach run`) with language packs. |

A week-1 vertical slice (hand-made German locale through `.ftl` → generated `_locales/de` → XPI → comm-central → TB running in German) proves the pipeline and retires the packaging/negotiation unknowns before the migration starts.

## Plan

Status as of 2026-12-11 in brackets at the end of each step.

1. #1387 [desktop] Pontoon project + l10n repo (created as `thunderbird/thundermail-add-on-l10n`); agree English sync model (needed by ~project midpoint). [Repo created 2026-11-16; sync model agreed; English approved 2026-12-09. Pontoon project next, through the l10n team's Jira ticket; Pontoon's write access to `main` is #1467.]
2. #1386 [services] Fluent runtime + in-repo `en-US` fallback + locale detection + manifest generation + **week-1 German proof** (~1 week, M). Starts immediately — engineer 1. [Done in #1394 and #1402, except the in-Thunderbird German run.]
3. #1090 [services] Submodule wiring, release guards, sync bot, staleness check, pin checklist, CI lint + contributor docs (~1 week, M). Starts immediately — engineer 2. [In review: #1436. Then the sync bot's token, #1466.]
   3b. #1388 [desktop] Verify/enable submodule support in the Taskcluster release checkout. [Not started.]
4. #1088 [services] String migration in 8–10 batches by area, starting with the add-on shell (#1089), then upload flow; dashboard/files; sharing/download; key recovery/backup; settings/deletion; errors/messages (2–3 weeks, L). Starts after #1386; doesn't wait for the l10n repo. [Done: #1402–#1404, #1412, #1414, #1432; review fixes #1451, #1460.]
   4b. #1390 [services] Server strings → reason codes: create and wire the `packages/shared` workspace package, shared enum, attach to the 21 `TRPCError`s and 2 REST error bodies, `errorToFluentId`, contract test; the client gate (PR #1346) is migrated afterwards behind a compatibility shim for already-shipped clients (S, 2–3 days, inside contingency). [Not started.]
5. #1091 [services] Machine-translation pass (Claude) for de/fr/it/ja, uploaded as Pontoon pretranslations (~2 days, S). Needs #1088 + #1387 and the locale announcement. [Waiting for the Pontoon project.]
   5b. #1468 [services] Ship the reviewed translations: move the submodule pin and add each locale to `SHIPPED_LOCALES`. [Waiting for #1436 and Pontoon.]
6. #1092 [services+desktop] QA: 4-locale matrix in TB Desktop — after comm-central vendoring, language packs, `ja-JP-mac`, and in the official packaged build (`messenger.jar`), not only local `mach run` (owner to be confirmed with desktop) — plus the web app; layout, dates, `<html lang>`, fallback drills (~1 week, M). Localizer testing is #1469. [Not started.]
7. (Follow-up, out of scope) #1389 services-ui locales and locale-source alignment.

## Estimates

**Engineering effort: 5–7 weeks** (28–39 working days) **+ up to 1 week contingency** (two named unknowns: Taskcluster submodule support; size of l10n review rework). AI-assisted, calibrated on this repo's delivery data (appendix).

| Work | Estimate |
|---|---|
| Fluent runtime, fallback, detection, manifest generation, pseudo-locale, outside-component strings | 4–6 days |
| String migration (~435 strings, 82 files, 8–10 batches) | 2–3 weeks |
| Server strings → reason codes (backend enum, client helper, gate contract, contract test) | 2–3 days |
| Lint + docs | 1–2 days |
| Submodule, release builds, guards, sync bot, pin checklist | 3–4 days |
| Pontoon intake + English corpus review rework + epic replacement | 3–5 days |
| Translation pass (4 locales) | 1–2 days |
| Desktop verification + QA | 4–5 days |

Elapsed time by staffing (3-person support-captain rotation takes 1 in 3 weeks off the table):

| Staffing | Elapsed |
|---|---|
| 1 engineer, in rotation | ~8–11 weeks (+ any holiday overlap) |
| 1 engineer, support weeks swapped onto external wait points | ~6–8 weeks |
| **2 engineers, staggered rotation (~1.3 FTE, never idles) — chosen** | ~5–6 weeks; limited by review speed |

Assumptions: engineer knows the codebase; reviews turn around in ~1 day (~15–20 PRs — at p75 review latency (~4 days) add 1–2 weeks); not stacked on a full normal workload. Excluded: l10n team lead time beyond the midpoint gate, native-speaker review of machine translations, design/copy time, dedicated QA (add ~1 week if the engineer covers it), services-ui. Confidence ±25%. Delivery: desktop uplifts the translation-only update within a week of landing (incl. ESR), so users get it at the next point/monthly release after the uplift.

## Risks

1. **External gate:** the Pontoon project/repo (#1387) must exist by the project midpoint; owned by desktop, but l10n team responsiveness is unproven.
2. **Review throughput** is the biggest schedule lever we control (see assumptions).
3. **Taskcluster submodules** unverified — guarded by the hard release check; tracked in #1388.
4. **Stale translations:** manual pinning means a forgotten pin ships old strings — release checklist + CI staleness warning.
5. **English leakage:** services-ui strings (en/de only) stay English in fr/ja/it; its locale choice (`localStorage`/`navigator.language`) may disagree with Thunderbird's UI language.
6. **Layout/locale edges:** German length, Japanese line-breaking, `ja-JP-mac` — covered by pseudo-locale + QA matrix.
7. **Translation freshness in Desktop:** strings freeze when `dist/` is vendored into comm-central; updates ride new landings/uplifts.
8. **Ramp-up:** Fluent is new to the team — short guide + careful review of early batches.

## Pontoon intake answers (sent via desktop, 2026-11-05)

1. **Product:** Thundermail Add-on — built-in Thunderbird Desktop add-on for Thunderbird Pro (Thundermail address, appointments, Send file sharing). Same UI runs at send.tb.pro.
2. **Code & format:** github.com/thunderbird/tbpro-add-on. Fluent `.ftl` only; manifest `messages.json` generated at build time. `en-US` authored here, bot-synced.
3. **Repo structure:** `mozilla-l10n/thundermail-addon-l10n` (name TBC): `<locale>/{addon,send}.ftl`, hyphenated BCP-47 folders, consumed as a pinned submodule.
4. **Locales:** launch de, fr, it, ja + `en-US` (~435 messages). First MT pass supplied by us (Claude flow, validated), uploaded as Pontoon pretranslations so localizers see them marked and review them; nothing machine-translated is committed to the repo directly. Community locales welcome; per-message English fallback makes partial locales safe.
5. **Testing:** see Testing strategy above.
6. **Cadence:** heavy source flow during migration, then feature-driven; translations snapshot per release; no hard string freeze initially, notice window before releases once stable. **Sequencing for `.ftl` in the l10n repo (kickoff-relative; dates live in the project tracker):** seed `en-US` about two weeks after kickoff, ready for the Pontoon test sync; the full ~435-message corpus follows incrementally over the migration (staffing-sensitive); MT files for de/fr/it/ja once the corpus is complete.
7. **Contacts:** engineering/project: **aaspinwall**; desktop manager as Pontoon liaison; backup to be named given the support rotation.
8. **Access we need from the l10n team:** a GitHub App or PAT, owned by them, that lets this repo's sync Action open PRs against the l10n repo.

## Appendix A — current state (evidence, 2026-10-30)

- `packages/addon/public/_locales/en/messages.json`: 10 keys (1 unused), consumed by the manifest and `src/menu.ts` via `browser.i18n`. English only.
- send-frontend: vue-i18n scaffold from PR #1093 (`src/composables/i18n.ts`, 3 footer keys); no `$t()` callers. ~435 hardcoded strings: ~384 across 82 of 141 `.vue` files, ~38 in `.ts/.js` (`lib/messages.ts`, `errorMessages.ts`), ~15 in add-on shell/experiments (`TBProMenu` 'Back', `MailAccounts` errors, `THUNDERMAIL_DISPLAY_NAME`).
- The add-on bundles ~26 of those `.vue` files (compose popup + management page).
- `<html lang="en">` and English `<title>`s hardcoded in all three HTML entries; no dayjs locales loaded.
- Desktop packaging verified: comm-central `thundermail/jar.mn` globs `extension/**`; `sync-to-builtin.sh` rsyncs all of `dist/`. New locale folders ship without comm-central changes.
- `dockerfiles/Dockerfile-frontend` copies only `packages/send/frontend` — hence the submodule location.
- Server-originated user-facing text (2026-11-06): 21 `TRPCError`s in `packages/send/backend/src/trpc/*` with English `message`s (e.g. `'Incorrect email or password'`, `'User already exists'`, `'Could not reset keys'`), 2 REST error bodies, and the client update gate's title/message from env (PR #1346). The frontend renders `error.message` directly in ~10 components (`LoginForm.vue:109`, `ErrorBoundary.vue:26`, `FolderView.vue:279`, …).

## Appendix B — reference: Mozilla VPN extension

- WebExtension `messages.json` (not Fluent) behind a `tr()` wrapper; `mozilla-l10n/mozilla-vpn-extension-l10n` as submodule at `src/_locales`; English hand-authored there with l10n-PM CODEOWNERS review; Python linters for placeholders/typography; 32 locales, ~99% complete, pre-translation enabled.
- Its daily submodule auto-bump bot has produced nothing since 2026-01-21 — motivated our manual-pin decision.
- Ships on AMO, **not** built into Firefox; Firefox's built-in VPN feature uses in-tree Fluent. We deviate: Fluent format, English authored in-app-repo, manual pinning.

## Appendix C — estimate calibration (repo data, 2026-04-01 → 2026-10-30)

- 219 human merged PRs (~31/month); one engineer authored 76%; median PR 175 lines / 4 files.
- Review latency: median 23 h, p75 ~4 days, p90 ~8 days.
- AI co-authored commits rose from 1–4/month (Jan–May) to 14–21/month (Jun–Aug).
- Comparables: #934 rebrand (12-file string sweep, merged same day) → extraction is cheap; #1093 (8 files, 13 days open) → setup PRs are review-bound, not code-bound.
- Earlier, non-AI estimates for reference: Option A (WebExtension JSON everywhere) 7–9 weeks; Option B (Fluent) 8–10 weeks.
