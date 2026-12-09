// Pseudo-locale smoke test (#1386): runs the web app in en-XA (accented,
// stretched, bracketed) and looks for English that never went through Fluent,
// plus horizontal overflow from the longer strings.
//
// Every word in the denylist fails the test except the brand terms in
// BRAND_TERMS, which are never pseudo-localized and are only logged as an
// `untranslated` annotation. #1088 batch 4 migrated the last of them.
//
// Lives in tests/dev because ?locale= is honoured only by dev-server builds,
// which is what the e2e stack runs. Registers its own account so it shares no
// state with the serial chain in send.spec.ts.

import { type Page } from "@playwright/test";

import { PLAYWRIGHT_TAG_DEV_DESKTOP } from "../../const/const";
import { dashboardLocators, fileLocators } from "../../pages/dev/locators";
import { expect, test } from "../../utils/dev/fixtures";
import { playwrightConfig } from "../../utils/dev/testUtils";

const ENGLISH_DENYLIST = [
  "Upload",
  "Download",
  "Delete",
  "Share",
  "Settings",
  "Sign out",
  "Log out",
  "Files",
  "Folder",
  "Create",
  "Cancel",
  "Save",
  "Copy",
  "Link",
  "Password",
  "Continue",
  "Back",
  "Close",
  "Send",
  "Thank you",
  "Login",
  "Log in",
  "Register",
  "Email",
  "Sign In",
  "Need help",
  "Privacy Policy",
  "Legal",
  "Page not found",
];
// Brand terms are never pseudo-localized; everything else is enforced.
const BRAND_TERMS = ["Send"];

async function expectLocalized(page: Page, label: string) {
  const text = await page.locator("body").innerText();
  const english = ENGLISH_DENYLIST.filter((word) => new RegExp(`\\b${word}\\b`).test(text));
  if (english.length) {
    test.info().annotations.push({
      type: "untranslated",
      description: `${label}: ${english.join(", ")}`,
    });
  }
  expect(
    english.filter((word) => !BRAND_TERMS.includes(word)),
    `${label}: migrated strings rendered in English`,
  ).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label}: horizontal overflow`).toBeLessThanOrEqual(0);
}

test.describe("Pseudo-locale", { tag: [PLAYWRIGHT_TAG_DEV_DESKTOP] }, () => {
  test("en-XA leaves no migrated English and no overflow", async ({ openSendContext }) => {
    const { page } = await openSendContext({ usesEmptyStorage: true });
    const {
      registerButton,
      emailField,
      passwordField,
      confirmPasswordField,
      submitButton,
      passphraseInputOverlay,
      backupKeysButtonOverlay,
    } = dashboardLocators(page);
    const { firstFolderRow, sharelinkButton } = fileLocators(page);
    const { password } = playwrightConfig;

    page.on("dialog", (dialog) => dialog.accept());
    await page.goto("/send?locale=en-XA");
    await expect(page.locator("html")).toHaveAttribute("lang", "en-XA");
    await expect(registerButton).toBeVisible();
    await expectLocalized(page, "login form");

    // Unknown address: the 404 page. The override survives in sessionStorage.
    await page.goto("/l10n-pseudo-missing-page");
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
    await expectLocalized(page, "404 page");

    await page.goto("/send");
    await registerButton.click();
    await expect(confirmPasswordField).toBeVisible();
    await expectLocalized(page, "register form");
    await emailField.fill(`l10n-pseudo${Date.now()}@tb.pro`);
    await passwordField.fill(password);
    await confirmPasswordField.fill(password);
    await submitButton.click();

    // Key backup overlay: carries the migrated "Log out" button.
    await expect(passphraseInputOverlay).not.toHaveValue("");
    await expectLocalized(page, "key backup");
    await backupKeysButtonOverlay.click();

    // Your Files, with the user menu open for the migrated "Sign out".
    await page.getByTestId("navlink-manage-files").click();
    await page.getByTestId("new-folder-button").click();
    await expect(firstFolderRow).toBeVisible();
    const avatar = page.locator(".user-menu .avatar");
    await avatar.click();
    await expectLocalized(page, "files + user menu");
    await avatar.click();

    // Share panel of the folder.
    await firstFolderRow.click();
    await expect(sharelinkButton).toBeVisible();
    await expectLocalized(page, "share panel");
  });
});
