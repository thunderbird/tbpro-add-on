# Release checklist

Manual steps before running `create-release` (see the README's
"Releasing a new version to production").

- [ ] **German seed is in the pin.** Until
  [thundermail-add-on-l10n#4](https://github.com/thunderbird/thundermail-add-on-l10n/pull/4)
  merges and the pin below moves past it, the l10n repo's German is an
  80-message sample: don't release, or the shipped German is mostly English.
  Drop this item once that has happened.
- [ ] **Bump the translations pin.** The submodule at
  `packages/send/frontend/src/l10n/locales/translations` is pinned by hand
  (#1090). Run `./scripts/check-l10n-pin.sh` from the repo root. If it warns,
  open a PR that moves the pin to the l10n repo's `main`:

  ```sh
  git submodule update --init packages/send/frontend/src/l10n/locales/translations
  git -C packages/send/frontend/src/l10n/locales/translations fetch origin main
  git -C packages/send/frontend/src/l10n/locales/translations checkout origin/main
  git add packages/send/frontend/src/l10n/locales/translations
  git commit -m "chore(l10n): bump translations to <short sha>"
  ```

  In the PR, link the l10n repo's `compare/<old>...<new>` and review anything
  in it that isn't a `.ftl` text change (a symlink, a new top-level file).
  Merge it before the release build, so the release ships the new strings.
