# Release checklist

Manual steps before running `create-release` (see the README's
"Releasing a new version to production").

- [ ] **Keep the pin until reviewed German is on l10n `main`.** German comes
  into the l10n repo as Pontoon pretranslations, reviewed there, not as a
  commit. Until that German is on `main`, keep the pin at `f2bcb40`: releases
  ship its 80-message German sample, with the rest in English. Meanwhile the
  l10n repo is removing its localized files
  ([thundermail-add-on-l10n#6](https://github.com/thunderbird/thundermail-add-on-l10n/pull/6)),
  and a pin without `de/` fails the production build. `check-l10n-pin.sh`
  warns that the pin trails `main`; that's expected until then. Drop this
  item once reviewed German is pinned.
- [ ] **Bump the translations pin.** The submodule at
  `packages/send/frontend/src/l10n/locales/translations` is pinned by hand
  (#1090). Run `./scripts/check-l10n-pin.sh` from the repo root. If it warns,
  and the item above allows it, open a PR that moves the pin to the l10n
  repo's `main`:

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
