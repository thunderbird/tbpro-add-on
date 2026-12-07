# Writing user-facing strings (Fluent)

Every string a user can see in the Send web app or the Thundermail add-on is a
[Fluent](https://projectfluent.org/fluent/guide/) message. Design and rationale:
[design/thundermail-l10n-investigation.md](design/thundermail-l10n-investigation.md).

## Where strings live

| Path (under `packages/send/frontend/src/l10n/`) | What |
|---|---|
| `locales/en-US/send.ftl` | Send UI (web app and add-on pages). **The English source of truth: edit here.** |
| `locales/en-US/addon.ftl` | Add-on shell: app menu, manifest strings (`addon-*` → `_locales/*/messages.json`). |
| `locales/translations/` | Git submodule → [thundermail-add-on-l10n](https://github.com/thunderbird/thundermail-add-on-l10n). Translations, written by Pontoon. **Never edit here.** Its `en-US/` is a bot-synced copy and is ignored at runtime. |
| `shipped.mjs` | `SHIPPED_LOCALES`: the translations the product loads. The submodule may hold more (e.g. machine pretranslations awaiting review); only these ship. |
| `locales/en-XA/` | Pseudo-locale generated from en-US (gitignored). |

Code calls `t('send-upload-title')` (or `tAround` for a sentence with markup in
the middle) from `@send-frontend/l10n`. A message missing from a locale falls
back to English per message; an empty value counts as missing.

Translations come from another repository, so treat them as untrusted text:
render `t()` and `tAround` output with `{{ }}`, `textContent` or another
text-only API, never with `v-html` or `innerHTML`, and never use it as a URL.

After a merge to `main` touching `en-US/`, the `l10n-sync-en-us` workflow opens
or updates a PR on the l10n repo; Pontoon picks the strings up from there.

## Rules for a message

```ftl
# Button that copies the share link for { $fileName } to the clipboard.
send-share-copy-link = Copy link for { $fileName }
```

- **ID:** `send-<area>-<meaning>` (add-on shell: `addon-<area>-<meaning>`),
  kebab-case, at least 6 characters. Name what it *means*, not where it sits.
- **The ID changes when the meaning changes.** Rewording in place keeps every
  translation of the old meaning live. Fix typos in place; anything a
  translator would translate differently gets a new ID (or `-v2`). Lint cannot
  catch this; reviewers do.
- **Translator comment required** on every message: where it appears, what it
  does, and what each placeable holds.
- **Placeables** have meaningful camelCase names (`{ $fileName }`, `{ $count }`),
  never `{ $a }`. A translation may only use variables the English has.
- **Brand terms** are never typed out: `{ -send-brand }` (Thunderbird Send),
  `{ -thundermail-brand }`, `{ -thunderbird-brand }`. They are defined once in
  `send.ftl` and never translated.
- **Plurals** select on `$count` and always end with a `*[other]` default:

  ```ftl
  send-upload-progress =
      { $count ->
          [one] Uploading { $count } file…
         *[other] Uploading { $count } files…
      }
  ```

- **`aria-label`, `title`, `placeholder`, `alt`** each get their own message,
  with a suffix naming the role. `t()` renders only a message's value, never
  its Fluent attributes, so `lint:ftl` fails on a message without a value:

  ```ftl
  # Placeholder of the search box above the file list.
  send-files-search-placeholder = Search files
  # Screen-reader label of the search box above the file list.
  send-files-search-label = Search your files
  ```

- **Typography** (enforced by `moz-fluent-lint`, same rules as the l10n repo):
  `’` not `'` in apostrophes, `‘…’` and `“…”` not ASCII quotes, `…` not `...`,
  and a blank line after every `##` group comment. Literal brand names in
  English text (Thunderbird, Thundermail, Mozilla) must be terms instead.
- No test-only messages or `{ "" }` values in `en-US/`: they would be synced to
  translators. Put fixtures in the test file.

## Checking your strings

```sh
cd packages/send/frontend
# Once: moz-fluent-linter needs Python 3.12+, installed from CI's hash-locked list.
python3.12 -m venv ~/.venvs/fluent-lint
~/.venvs/fluent-lint/bin/pip install --only-binary :all: --require-hashes \
  -r src/l10n/fluent-lint-requirements.txt
PATH="$HOME/.venvs/fluent-lint/bin:$PATH" pnpm lint:ftl
```

`lint:ftl` runs `scripts/check-ftl.mjs` (syntax, empty values, messages
without a value, duplicate IDs, unknown terms/messages, symlinked or oddly
named `.ftl` files and locale folders;
in a translation, a variable en-US lacks or a term or message the translation
does not define is an error, a missing ID a warning)
and then `moz-fluent-lint` with the vendored `src/l10n/linter_config.yml`. CI
runs both in `validate.yml`.

**Pseudo-locale:** `pnpm dev` generates `en-XA` (accented, ~35 % longer,
bracketed). Open any dev page with `?locale=en-XA`: English that is still
hard-coded stands out, and so does clipped layout. The e2e spec
`packages/send/e2e/tests/dev/l10n-pseudo.spec.ts` does the same automatically
(denylisted English words, horizontal overflow). `?locale=` works in dev and
test builds only, and `?locale=` with no value clears it.

## Translations in this repo

The submodule is optional for development: without it (`git clone` without
`--recurse-submodules`) the app and e2e run English-only. To see the
translations, run `git submodule update --init`. After pulling a change that
moves the pin, run `git submodule update` (or set
`git config submodule.recurse true` once). Otherwise the old checkout stays,
and `git commit -a` commits the old pin back. German in unit tests comes
from a frozen copy in `src/l10n/test-fixtures/de/` (checked by `lint:ftl`), so
the tests do not depend on the pin. Don't add German for new strings there:
new tests assert on `en-XA` or an inline `FluentResource`, so German is only
ever written in Pontoon.

**Shipping a locale** = one line in `src/l10n/shipped.mjs` (plus its two file
paths in `src/l10n/sources.ts`, which a unit test keeps in step) and a
translations pin bump, after the l10n team approves the locale. The web app,
the add-on's `_locales` and `lint:ftl` all read that list; locales outside it
are not even bundled.

The pin is bumped by hand once per release (see
[release-checklist.md](release-checklist.md)); production builds fail when the
submodule is missing, and CI warns when the pin trails the l10n repo's `main`
and fails when it is not on `main` at all.
