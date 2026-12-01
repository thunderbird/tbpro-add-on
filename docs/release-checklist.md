# Release checklist

Manual steps before running `create-release` (see the README's
"Releasing a new version to production").

- [ ] **Bump the translations pin.** The submodule at
  `packages/send/frontend/src/l10n/locales/translations` is pinned by hand
  (#1090). If the `Check the translations pin` step in `validate.yml` warned,
  open a PR that moves it to the l10n repo's `main`:

  ```sh
  git submodule update --init packages/send/frontend/src/l10n/locales/translations
  git -C packages/send/frontend/src/l10n/locales/translations fetch origin main
  git -C packages/send/frontend/src/l10n/locales/translations checkout origin/main
  git add packages/send/frontend/src/l10n/locales/translations
  git commit -m "chore(l10n): bump translations to <short sha>"
  ```

  Merge it before the release build, so the release ships the new strings.
