# Thundermail add-on shell — English (United States) source strings.
# Menu entries plus the manifest strings (add-on name, description, cloud file
# provider name). packages/addon/scripts/gen-locales.mjs turns every addon-*
# message into _locales/<locale>/messages.json (addon-menu-sign-in →
# menuSignIn); those messages may use terms but no variables or selectors.

## Manifest

# Add-on name in the Add-ons Manager and the app menu.
addon-thunderbird-pro = { -thundermail-brand }
# Add-on description in the Add-ons Manager.
addon-extension-description = { -thundermail-brand } gives you an email address, appointment scheduling, and the ability to send large files with end-to-end encryption.
# Name of the cloud file provider in Composition > Attachments settings.
addon-thunderbird-send = { -send-brand }

## App menu

addon-menu-sign-in = Sign in to { -thundermail-brand }
addon-menu-sign-out = Sign out
# Tooltip of the sign-in menu entry while signed in.
addon-menu-signed-in-tooltip = Signed in to { -thundermail-brand }
# Opens the account dashboard in a tab.
addon-menu-manage-dashboard = Account Dashboard
# Opens the file manager in a tab.
addon-menu-manage-send = Manage { -send-brand } Files
# “Appointment” is a product name.
addon-menu-open-appointment = Open Appointment
# Label of the back button in the signed-in submenu, used only when Thunderbird
# provides no back label of its own.
addon-menu-back = Back

## Page titles

# Title of the upload window.
addon-popup-title = Upload with { -send-brand }
# Tab title of the add-on management page.
addon-management-title = { -thundermail-brand } Add-on

## Management page

# Above the sign-in button on the add-on’s settings page while signed out.
addon-management-sign-in = Sign in with { -thundermail-brand } to use { -send-brand } or restore access to your encrypted files.
