# Thundermail / Send — English (United States) source strings.
# IDs change when meaning changes. A comment is added where the ID and the text
# leave something open: placeables, where the text appears, grammar, state.
# Markup: only <strong>, <em>, <br> and <a data-l10n-name="…"> are rendered.
# Keep the tags and the data-l10n-name values; translate the text inside them.
# Brand names are terms, defined in brands.ftl.

## Shared strings: upload window, sign-out, copying links, the generic error.

# Title of the upload window opened from the message compose window.
send-popup-title = Share with { -send-brand }
send-upload-progress =
    { $count ->
        [one] Uploading { $count } file…
       *[other] Uploading { $count } files…
    }
# Button on the key backup page.
send-log-out = Log out
# Entry in the user menu.
send-sign-out = Sign out
send-copy-link = Copy link
send-link-copied = Link copied
# Shown when the server reports a failure we have no specific text for.
send-error-unknown = Something went wrong. Please try again.

## Upload flow: drop zone, progress, upload steps, errors.

# Screen-reader label of the region shown while files upload.
send-upload-in-progress-label = Files are being uploaded
# Screen-reader label of the drop zone on the web app.
send-upload-dropzone-label = Drop files here or click to select files for upload
# Text of the drop zone in the upload window (“tap” covers touch screens).
send-upload-dropzone-instructions = Drop files here or tap to upload
send-upload-selected-files =
    { $count ->
        [one] Selected Files ({ $count } file):
       *[other] Selected Files ({ $count } files):
    }
# Screen-reader label of one picked file. { $position } and { $total } count
# the files; { $size } is a localized size like “2.5 MB”.
send-upload-file-item-label = File { $position } of { $total }: { $fileName }, { $size }
send-upload-remove-file-label = Remove { $fileName } from upload list
send-upload-completed-files =
    { $count ->
        [one] Completed Uploads ({ $count } file):
       *[other] Completed Uploads ({ $count } files):
    }
# Screen-reader label. { $size } is a localized size like “2.5 MB”.
send-upload-completed-item-label = Completed upload: { $fileName }, { $size }
# Status tag next to a file.
send-upload-status-uploaded = Uploaded
send-upload-failed-files =
    { $count ->
        [one] Failed Uploads ({ $count } file):
       *[other] Failed Uploads ({ $count } files):
    }
# Screen-reader label. { $size } is a localized size like “2.5 MB”.
send-upload-failed-item-label = Failed upload: { $fileName }, { $size }
# Status tag next to a file.
send-upload-status-failed = Failed
# Screen-reader label of the upload button.
send-upload-button-label =
    { $count ->
        [one] Upload { $count } selected file
       *[other] Upload { $count } selected files
    }
send-upload-button =
    { $count ->
        [one] Upload { $count } File
       *[other] Upload { $count } Files
    }
# { $current } and { $total } count the files (“3/5”).
send-upload-processing-file = Processing { $fileName }… ({ $current }/{ $total })
send-upload-success-count =
    { $count ->
        [one] Successfully uploaded { $count } file
       *[other] Successfully uploaded { $count } files
    }
# { $count } uploaded files, { $failed } the number of files that failed.
send-upload-partial-failure =
    { $count ->
        [one] Uploaded { $count } file (failed: { $failed })
       *[other] Uploaded { $count } files (failed: { $failed })
    }
# { $message } is a technical detail, usually English.
send-upload-error-processing = Error processing files: { $message }
# { $message } is a technical detail, usually English.
send-upload-error-file-failed = Upload failed for { $fileName }: { $message }
# Used as { $message } in the two errors above when the cause is unknown.
send-upload-error-unknown-detail = Unknown error
# { $max } is a localized size like “2.5 GB”.
send-upload-error-size-exceeded = Your upload exceeds the maximum upload size ({ $max }). Please remove the oversized files and try again.
# { $max } is a localized size like “2.5 GB”.
send-upload-error-file-too-big = Your file size is not supported, please try with files smaller than { $max }
send-upload-error-storage-limit = Uploading this file would exceed your storage limit. Please delete some files and try again.
send-upload-error-storage-limit-alert = Error uploading { $fileName }. Uploading this file would exceed your storage limit. Please delete some files and try again.
# Fallback when an upload fails without a more specific message.
send-upload-error-generic = There was an error uploading your file, please try again or raise an issue
# Fallback on the upload error step when no other message is available.
send-upload-error-retry = Upload failed. Please try again.
# Shown when the passphrase was changed on another device.
send-upload-error-keychain-locked = Cannot upload: encryption keys are locked. Please re-enter your passphrase.
send-upload-error-not-uploaded = Could not upload file
send-upload-error-file-not-uploaded = Could not upload file { $fileName }
send-upload-error-no-share-link = The upload finished but no share link was returned. Please try again.

## Upload progress stages (status tag next to the file).

send-progress-stage-idle = Starting…
# While a checksum of the file is computed.
send-progress-stage-hashing = Hashing…
send-progress-stage-preparing = Preparing…
send-progress-stage-encrypting = Encrypting…
send-progress-stage-uploading = Uploading…
send-progress-stage-downloading = Downloading…
send-progress-stage-decrypting = Decrypting…
send-progress-stage-processing = Processing…
send-progress-stage-completed = Completed
send-progress-stage-error = Error
# Placeholder name while the file name is not known yet.
send-progress-file-pending = Processing file…
# Screen-reader summary. { $stage } is one of the stage tags above,
# { $percent } a number from 0 to 100.
send-progress-status-label = Processing { $fileName }: { $stage }, { $percent }% complete
send-upload-uploading = Uploading…

## Upload steps (upload window opened from the compose window).

# Shown in capitals above the step title.
send-upload-step-indicator = STEP { $current } OF { $total }
send-upload-button-back = Back
send-upload-button-cancel = Cancel
send-upload-button-next = Next
# Also the title while uploading and on the error screen.
send-upload-expiration-title = Select File Expiration
send-upload-button-try-again = Try again
send-upload-failed-title = Upload failed
send-upload-failed-description = We encountered an error while uploading your file. This could be due to network issues or file size limitations. Please check your connection and try again.
# Uploads the files and creates the share link.
send-upload-button-create-link = Create Link
send-upload-expiration-description = Choose when the download link expires
send-upload-expiration-never = Never expire
send-upload-expiration-hours =
    { $count ->
        [one] Expire in { $count } hour
       *[other] Expire in { $count } hours
    }
# The preselected choice.
send-upload-expiration-days-default =
    { $count ->
        [one] Expire in { $count } day (default)
       *[other] Expire in { $count } days (default)
    }
send-upload-expiration-days =
    { $count ->
        [one] Expire in { $count } day
       *[other] Expire in { $count } days
    }
# Choice that reveals a date and time picker.
send-upload-expiration-custom = Select date and time
# Label of the date and time picker.
send-upload-expiration-custom-field = Select date and time
send-upload-password-title = Create File Password
send-upload-password-description = A file password provides an extra layer of security in case your email is accessed by an unintended recipient.
send-upload-password-protect = Protect this file with a password (recommended)
# A required-field asterisk follows it.
send-upload-password-label = File Password
send-upload-password-placeholder = Enter password
# Screen-reader label of the eye button while the password is hidden.
send-upload-password-show = Show password
# Screen-reader label of the eye button while the password is visible.
send-upload-password-hide = Hide password
send-upload-password-help = Share this password with your recipient using a separate communication channel.
send-upload-success-title = Link Created Successfully
send-upload-button-close = Close
send-upload-success-heading = Your file has been uploaded!
send-upload-success-description = Share this link with your recipient. They will need the password to access the file.
# Copies the share link.
send-upload-button-copy = Copy

## Files list and folder navigation.

send-files-title = Your Files
# { $message } is a technical detail, usually English.
send-files-error-loading = Error loading folder: { $message }
send-files-button-retry = Retry
# Shown when the folder holds no files.
send-files-empty-title = No files
send-files-empty-description = Uploaded files will appear here.
# Column header above the file and folder names.
send-files-column-name = Name
# Below a file name. { $time } is an already translated relative time, e.g. “3 days ago”.
send-files-file-last-modified = Last modified { $time }
# Below a folder name. { $time } is an already translated relative time, e.g. “3 days ago”.
send-files-folder-last-modified = Last modified { $time }
# Dialog title when the list does not know whether it is a file or a folder.
send-files-delete-item-title = Delete Item?
send-files-delete-folder-title = Delete Folder?
send-files-delete-file-title = Delete File?
send-files-button-new-folder = New Folder
# Saves the new name of a file or folder.
send-files-button-rename = Rename
# Screen-reader label of the side bar next to the file list.
send-files-sidebar-label = File management sidebar
# Screen-reader heading.
send-files-actions-heading = File Management Actions
# Screen-reader heading.
send-files-upload-heading = Upload Files
# Screen-reader label of the upload area.
send-files-upload-zone-label = Drag and drop files here to upload, or click to select files
# Text inside the upload area; it wraps to fit (“tap” covers touch screens).
send-files-upload-zone-text = Drop files here or tap to upload

## File and folder details panel.

# Screen-reader label.
send-files-close-folder-info = Close folder info
# Screen-reader label.
send-files-close-file-info = Close file info
# Label above the date a file was created.
send-files-file-created = Created
# Label above the date a folder was created.
send-files-folder-created = Created
# Label above the date a file last changed.
send-files-file-modified = Modified
# Label above the date a folder last changed.
send-files-folder-modified = Modified
# Shown when the file’s upload has expired.
send-files-expired = Expired
send-files-reported = This file has been reported for abuse. Please contact support if you believe this is a mistake.

## Share links: create, show once, list.

# Label of the menu that sets when a new share link expires.
send-share-expiration-label = Link Expires
send-share-expiration-custom = Custom date and time
send-share-password-label = Password
send-share-creating = Creating…
# Creates a share link for the selected file or folder.
send-share-button-create-link = Create Share Link
send-share-error-passwordless-flag = The link was created, but its password status could not be updated.
send-share-error-create = Failed to create share link. Please try again.
send-share-error-unexpected = An unexpected error occurred.
send-share-new-link-label = Your new link
# Screen-reader label.
send-share-new-link-field = New share link
# Button next to the new link.
send-share-new-link-copy = Copy
# The same button for 3 seconds after a click.
send-share-new-link-copied = Copied!
# Shown below a new link that has no password.
send-share-new-link-notice = This link is only viewable by you now and cannot be retrieved if lost. You can generate more links at any time.
send-share-existing-links = Existing Links
# Screen-reader label.
send-share-link-field = Share link
# Tooltip on an existing link that has no password.
send-share-passwordless-tooltip = Links without a password can only be viewed upon creation. You can delete this link to revoke access and create a new one anytime.
send-share-link-copied = Copied!
send-share-delete-link = Delete link
# Tag on a link that needs a password.
send-share-status-password = Password
# Tag on a link that is locked after too many wrong passwords.
send-share-status-locked = Locked

## Share link page (recipient): password form, file details, download.

send-download-ready-title = Your file is ready to download securely
send-access-title = This file is password protected
# A required-field asterisk follows it.
send-access-password-label = Password
send-access-password-prompt = Enter the password provided by the sender
send-access-button-continue = Continue
send-access-error-incorrect = This password is incorrect
send-access-attempts-remaining =
    { $count ->
        [one] { $count } attempt remaining.
       *[other] { $count } attempts remaining.
    }
send-access-error-locked = This link has been locked after too many incorrect attempts.
# The link was revoked or has expired.
send-access-error-invalid = This share link is no longer valid
send-access-error-generic = An error occurred while processing your request
# Shown in capitals.
send-download-file-information = FILE INFORMATION
# Label of the sender’s email address.
send-download-sender = Sender
send-download-unknown-sender = Unknown sender
send-download-filename = Filename
send-download-unknown-file = Unknown file
send-download-filesize = Filesize
# Shown instead of the file checksum when there is none.
send-download-not-available = Not available
# Shows or hides the file checksum.
send-download-view-checksum = View checksum
# SHA-256 is the name of the algorithm.
send-download-checksum-label = Hash (SHA-256)
# Tooltip of the button that copies the checksum.
send-download-checksum-copy = Copy to clipboard
# The same tooltip for 2 seconds after a click.
send-download-checksum-copied = Copied!
send-download-button = Download
# Dialog shown before a download starts.
send-download-confirm-title = Before you download
send-download-confirm-intro = You’re about to download a file through { -send-brand }.
send-download-confirm-not-scanned = Files sent with { -send-brand-short } are end-to-end encrypted and aren’t scanned for viruses or malware.
send-download-confirm-trust = Only download files you trust.
send-download-confirm-security = Use your own security software to protect your device.
send-download-confirm-liability = { -thunderbird-brand } is not responsible for any issues resulting from this download.
# Link to the support site.
send-download-support = Support
send-download-privacy-policy = Privacy Policy

## Dashboard cards.

# Card that opens the file manager.
send-dashboard-manage-files-title = Manage Files
send-dashboard-manage-files-description = Open or manage your encrypted file storage in one secure place.
send-dashboard-manage-files-button = Access Your Files
# Card on the add-on management page.
send-dashboard-addon-description = Encrypted Storage: Manage your files and settings in the { -send-brand-short } dashboard.
# Opens the dashboard in a tab.
send-dashboard-addon-button = Open Dashboard

## Files store: upload and download errors, download progress.

send-upload-error-not-signed-in = You are not fully signed in. Please sign in again.
# “ownerId” is a field name; keep it.
send-upload-error-no-user-id = Cannot upload: user session is missing a user id (ownerId would be empty).
# Short form shown as the reason an upload failed.
send-upload-error-storage-limit-short = Uploading this file would exceed your storage limit.
# Reason an upload failed when the file is over the size limit.
send-upload-error-too-big = Too big
send-upload-error-failed-for = Upload failed for { $fileName }
# { $message } is a technical detail, usually English.
send-upload-error-failed-detail = Upload failed: { $message }
# Progress title.
send-download-progress-downloading = Downloading file
# Progress title.
send-download-progress-decrypting = Decrypting file
# The folder’s key is missing on this device.
send-download-error-no-key = Wrapping key not found
# Shown when the key on this device can’t open a folder.
send-error-folder-key-mismatch = This folder couldn’t be unlocked with the encryption key on this device. Restore your encryption key and try again.
# None of the file’s parts could be found.
send-download-error-no-pieces = No valid pieces found

## Sign-in and startup problems (also shown before the main app loads).

send-login-required = You need to log in to your { -mozilla-account-brand }. Make sure you’re in the allow list for alpha access.
# Button that runs the check again; the texts below quote its label.
send-boot-button-retry = Retry
send-boot-cookies-blocked-title = { -thunderbird-brand } is blocking cookies for { -send-brand-short }
# The quoted names are settings; use their names in the localized application.
# “→” separates menu levels; point it the other way (“←”) in right-to-left
# languages. “Retry” is the button above (send-boot-button-retry); use the same
# translation.
send-boot-cookies-blocked-body = { -send-brand-short } stores a cookie to keep you signed in, and your browser is currently refusing it. Open Settings → Privacy & Security → Web Content and turn on “Accept cookies from sites”. If that is already on, also set “Accept third-party cookies” to “From visited”. Then choose “Retry”.
send-boot-storage-blocked-title = { -thunderbird-brand } is blocking storage for { -send-brand-short }
# Same settings, “→” and “Retry” button as above.
send-boot-storage-blocked-body = { -send-brand-short } keeps your sign-in state and encryption keys in browser storage, and your browser is refusing access to it. This happens when all cookies are blocked. Open Settings → Privacy & Security → Web Content and turn on “Accept cookies from sites”, then choose “Retry”.
send-boot-app-load-failed-title = { -send-brand-short } could not start
# “Retry” is the button label (send-boot-button-retry); use the same translation.
send-boot-app-load-failed-body = The application failed to load. Choose “Retry” to reload the page. If this keeps happening, please let us know.

## Navigation and app shell: header, footer, user menu.

# Header and footer link to the account overview page.
send-nav-dashboard = Dashboard
send-nav-manage-files = Manage Files
send-nav-settings = Settings
# Footer link to the sign-in page, shown while signed out.
send-nav-login = Log in
# Footer link to the service status page.
send-nav-status = Status
send-nav-support = Need help? Visit Support
# Footer link to the page where users suggest features.
send-nav-ideas = Ideas?
# Screen-reader label.
send-nav-breadcrumb-label = Breadcrumb navigation
# Screen-reader label of one breadcrumb entry.
send-nav-breadcrumb-item = Go to { $folderName } folder
# User menu entry that opens the account website.
send-menu-account = Account
send-menu-manage-subscription = Manage subscription
send-menu-support = Support

## Sign-in and sign-out pages, compose popup setup prompt.

send-logout-title = You’re logged out
# In the add-on window. { $count } is the seconds left.
send-logout-closing =
    { $count ->
        [one] This page will close in { $count } second…
       *[other] This page will close in { $count } seconds…
    }
# On the web. { $count } is the seconds left.
send-logout-redirecting =
    { $count ->
        [one] You will be redirected to the homepage in { $count } second…
       *[other] You will be redirected to the homepage in { $count } seconds…
    }
# Tab that opens after signing in from the add-on.
send-auth-complete-title = Authentication Complete
send-auth-complete-body = You can now close this window and return to { -thunderbird-brand }.
# Shown when a share link was locked after too many wrong passwords.
send-locked-title = This folder is locked
# Upload window while signed out.
send-popup-login-title = Please log in to continue
send-popup-login-body = A new window has been opened for you to log in.
# Upload window when the encryption key is not set up yet.
send-popup-setup-title = Finish setting up { -send-brand-short }
send-popup-setup-body = To continue your upload, please complete your passphrase setup/recovery.
send-popup-setup-button = Continue Setup

## Welcome page (first sign-in from the add-on).

send-welcome-signed-in = Sign-in complete.
send-welcome-title = Welcome to { -thundermail-brand }!
# Card about the mail account.
send-welcome-mail-title = Account added
send-welcome-mail-body = Your { -thundermail-brand } account has been automatically added to { -thunderbird-brand } Desktop.
# Card about file sharing.
send-welcome-send-title = Finish setup
send-welcome-send-body = Next, set your encryption password. Then you’re ready to send encrypted files or manage them from your { -thundermail-brand } account menu.
send-welcome-send-button = Set encryption password

## Settings page and account overview.

send-settings-title = Settings
send-settings-delete-failed = Something went wrong deleting your data. Please try again.
# Dashboard greeting. { $name } is the user’s name; the first line is shown in
# small capital letters, the rest below it.
send-dashboard-greeting =
    Welcome,
    { $name }
send-storage-title = { -send-brand-short } Storage
# { $used } and { $limit } are localized sizes, e.g. “2 GB of 20 GB”.
send-storage-used = { $used } of { $limit }
send-support-title = Need Support?
send-support-account = Need help with your account?
send-support-desktop = Troubleshooting for desktop
send-support-encryption = Learn more about encryption
send-support-export = Export your data
send-security-title = Security & Privacy
send-security-description = Download a backup of your active encryption key, or reset your account if your key becomes locked or inaccessible.
# Opens the encryption key settings.
send-security-key-button = Encryption Key
send-security-recover-button = Recover Access
send-security-locked = File access is locked. Restore or reset your encryption key to access file storage.
send-security-learn-more = Learn more
# Card for users who don’t have the desktop app yet.
send-dashboard-desktop-description = To use { -send-brand-short } in { -thunderbird-brand } Desktop, install it and sign in from the { -thunderbird-brand } menu.
# Opens the desktop app download page.
send-dashboard-desktop-button = Download
# Alternative text of the desktop app screenshot.
send-dashboard-desktop-image = { -thunderbird-brand } desktop app

## Delete Send data (settings page).

# Heading of the section and of the confirmation card.
send-delete-data-title = Delete { -send-brand-short } Data
send-delete-data-summary = Permanently delete all encrypted files in your { -thundermail-brand } { -send-brand-short } storage.
# Opens the confirmation card.
send-delete-data-link = Delete { -send-brand-short } data
send-delete-data-warning = This will permanently delete all encrypted files in your { -thundermail-brand } { -send-brand-short } storage.
send-delete-data-subscription = Your { -thundermail-brand } subscription will not be affected.
send-delete-data-export = Be sure to export any files you want to keep before continuing.
# Required checkbox.
send-delete-data-understand = I understand my encrypted files will be permanently deleted.
send-delete-data-key-label = Enter your Encryption Key to confirm
send-delete-data-key-placeholder = Your passphrase goes here
# Tooltip of the eye button while the key is hidden.
send-delete-data-key-show = Show Encryption Key
# Tooltip of the eye button while the key is visible.
send-delete-data-key-hide = Hide Encryption Key
send-delete-data-button = Delete { -send-brand-short } Data
send-delete-data-cancel = Cancel
send-delete-data-mismatch = Encryption Key does not match. Please try again.
send-delete-data-invalid = Invalid Encryption Key format
send-delete-data-done-title = Your { -send-brand-short } data has been deleted
send-delete-data-done-body = All encrypted files in your { -thundermail-brand } { -send-brand-short } storage have been permanently deleted. You can start fresh now.
send-delete-data-done-mail = Your { -thundermail-brand } data was not affected.
# Reloads the account overview.
send-delete-data-done-button = Return to dashboard

## Admin page: delete a user’s data (staff only).

send-admin-title = Delete User Data
send-admin-loading = Loading users…
send-admin-load-failed = Failed to load users.
send-admin-deleted = User data for <strong>{ $email }</strong> was successfully deleted.
send-admin-back = Back to user list
# Second confirmation.
send-admin-final-warning = This will permanently delete all data for <strong>{ $email }</strong>. This cannot be undone.
send-admin-are-you-sure = Are you sure?
send-admin-delete-failed = Delete failed. Please try again.
# Final delete button.
send-admin-delete-confirm = Yes, delete everything
# The same button while the request runs.
send-admin-deleting = Deleting…
send-admin-cancel = Cancel
# First confirmation.
send-admin-first-warning = You are about to delete all data for <strong>{ $email }</strong>.
send-admin-continue = Continue
send-admin-hint = Select a user to delete their data.
send-admin-no-users = No users found.

## Encryption keys: first backup, recovery, management, reset.

# Heading of the first-time key backup overlay.
send-keys-backup-title = Complete your encryption setup
send-keys-backup-e2e = { -send-brand } uses end-to-end encryption.
send-keys-backup-intro = To finish setting up, you’ll need to create a recovery key. This key lets you access your encrypted files if you sign in on a new device, reinstall { -thunderbird-brand }, or get logged out.
# The bold text is the button below (send-keys-backup-button); use the same translation.
send-keys-backup-finalized = Your key is finalized when you click <strong>Download and Continue</strong>.
send-keys-backup-button = Download and Continue
# “It” is the key.
send-keys-backup-save = Save a copy in a safe place. <strong>It’s never stored on our servers and cannot be recovered if lost.</strong>
# A required-field asterisk follows it.
send-keys-field-label = Encryption Key
# Tooltip of the eye button while the key is hidden.
send-keys-field-show = Show
# Tooltip of the eye button while the key is visible.
send-keys-field-hide = Hide
# Tooltip of the button that makes a new key (a verb).
send-keys-field-regenerate = Regenerate
# Tooltip (a verb).
send-keys-field-copy = Copy
send-keys-restore-title = Recover Access with Your Encryption Key
send-keys-restore-description = Enter your encryption key to verify your identity to access encrypted files and be able to upload new files.
# A required-field asterisk follows it.
send-keys-restore-label = Enter Encryption Key code
send-keys-restore-continue = Continue
send-keys-restore-cancel = Cancel
# Starts over with a new key when the old one is lost.
send-keys-restore-reset = Reset Access
send-keys-restore-invalid = Invalid passphrase format
# { $count } is how many words were typed.
send-keys-error-word-count = Expected 6 words, got { $count }
send-keys-manage-title = Manage Encryption Key
send-keys-manage-description = This key restores your profile when you sign in on a new device. Your files are always encrypted locally, and the key is never stored on our servers. Save or download it to a secure place for future use.
# Tooltip of the eye button while the key is hidden.
send-keys-manage-show = Show key
# Tooltip of the eye button while the key is visible.
send-keys-manage-hide = Hide key
# Tooltip.
send-keys-manage-copy = Copy to clipboard
# Tooltip.
send-keys-manage-download = Download key
# Heading of the key reset section and of the reset dialog.
send-keys-reset-title = Reset Encryption Key
send-keys-reset-description = Resetting your encryption key permanently removes all files and clears your encrypted storage. This action cannot be undone.
send-keys-reset-button = Reset encryption key
# Reset dialog, above the new key.
send-keys-reset-new-key = This is your new encryption key. Save a copy in a safe place: it’s never stored on our servers and cannot be recovered if lost.
# The bold text is the confirm button (send-keys-reset-confirm); use the same translation.
send-keys-reset-stays-active = Your current key stays active until you click <strong>Download key and reset</strong>. After that, files encrypted with your previous key will no longer be accessible.
send-keys-reset-new-key-label = New Encryption Key
# Required checkbox.
send-keys-reset-understand = I understand I’ll lose access to my old files.
send-keys-reset-cancel = Cancel
# Downloads the new key and replaces the old one.
send-keys-reset-confirm = Download key and reset
# Heading when the keys on this device no longer match the account.
send-keys-changed-title = Warning
send-keys-changed-body = Your keys are incorrect. This may happen if you reset your passphrase on a different device. Click below to clear the outdated keys on this device; you’ll then be asked for your new passphrase to restore access.
send-keys-changed-button = Enter new passphrase

## Confirmations: delete a file or folder, report content.

# { $name } is the folder’s name.
send-confirm-delete-folder = Are you sure you want to delete the folder “<strong>{ $name }</strong>”?
# { $name } is the file’s name.
send-confirm-delete-file = Are you sure you want to delete the file “<strong>{ $name }</strong>”?
# Folders only.
send-confirm-delete-contents = This will also delete all files and folders contained within it.
send-confirm-delete-irreversible = This action cannot be undone.
# Confirm button of the delete dialog.
send-confirm-delete-yes = Yes, Delete
# The same button while the request runs.
send-confirm-deleting = Deleting…
send-confirm-delete-cancel = Cancel
send-report-thanks = Thank you for your report!
# Below a shared file’s details; the link below follows.
send-report-question = Is this content harmful?
# Link that starts a report.
send-report-link = Report it
# The link sends the report.
send-report-confirm = Please confirm your report <a data-l10n-name="report">here</a>

## Sign-in forms and authentication pages.

send-login-email-label = Email
send-login-password-label = Password
# Submits the sign-in form (a verb).
send-login-button = Log in
send-login-error-email = Please enter a valid email address
send-login-error-password = Password must be at least 12 characters long and contain at least one number and one special character
send-register-confirm-label = Confirm Password
# Submits the registration form (a verb).
send-register-button = Register
send-register-error-mismatch = Passwords do not match
# Below the sign-in form; the link switches to the registration form (“register” is a verb).
send-login-or-register = Or <a data-l10n-name="register">register</a>
send-login-redirecting = Redirecting to { -thundermail-brand } login…
send-auth-sign-in = Sign In
send-auth-error-title = Authentication Error
send-auth-redirecting-login = Redirecting to login page…
send-auth-success-title = Authentication Successful
send-auth-redirecting-dashboard = Redirecting to your dashboard…
send-auth-failed = Authentication failed
send-auth-error-backend = Backend authentication failed
# The page that finishes signing in from the add-on was opened without a sign-in in progress.
send-auth-error-no-addon-token = No pending add-on token found in storage
send-auth-error-addon-token-timeout = Timed out waiting for pending add-on token
# Three animated dots follow it.
send-auth-completing = Completing authentication

## Page not found, error dialog, footer links.

# Shown below the number 404.
send-not-found = Page not found
send-feedback-support = Need help? Visit Support
# { $message } is the error text.
send-error-boundary = An error occurred: { $message }
send-footer-privacy-policy = Privacy Policy
# Footer link to the legal notices and terms.
send-footer-legal = Legal

## Version notices: testing build, update available, update required.

# Banner on test servers.
send-gate-testing = You are using a testing version of { -send-brand }. It may be unstable.
# Screen-reader label of the button that hides a banner.
send-gate-dismiss = Dismiss
send-gate-update-title = Update available
# Banner text inside Thunderbird.
send-gate-update-thunderbird = A new version of { -send-brand-short } is available. Update { -thunderbird-brand } and its add-ons to get it.
# Banner text in a browser.
send-gate-update-reload = A new version of { -send-brand-short } is available. Reload the page to get it.
# Read out by screen readers when the banner appears. { $message } is the banner text.
send-gate-update-announcement = Update available. { $message }
# Screen that replaces the app inside Thunderbird when it is too old.
send-gate-block-title-thunderbird = Update { -thunderbird-brand } to continue using { -send-brand-short }
# The same screen in a browser.
send-gate-block-title-reload = Reload to continue using { -send-brand-short }
send-gate-block-message-addon = This version of the { -send-brand-short } add-on is no longer supported.
send-gate-block-message-web = This version of { -send-brand-short } is out of date. Reload the page to get the latest version; if that does not help, clear your browser cache.
# Shows the update steps below.
send-gate-how-to-update = How to update
# “Help > About” is a menu path; use the names in the localized application.
send-gate-step-about = Open Help > About { -thunderbird-brand } and install any available update.
# “Add-ons and Themes” and “Check for Updates” are names in the localized application.
send-gate-step-addons = Open Add-ons and Themes, click the gear icon and choose Check for Updates.
send-gate-step-restart = Restart { -thunderbird-brand }.
# { $version } is the running version.
send-gate-version-current = You are using version { $version }.
# { $version } is the running version, { $minVersion } the oldest one the server accepts.
send-gate-version-required = You are using version { $version }; version { $minVersion } or newer is required.
send-gate-reload = Reload

## Startup check panel (shown before the main app loads).

# Screen-reader label of the spinner.
send-boot-starting = Starting { -send-brand }
send-boot-failed-heading = Startup check failed
# Starts the app although a check failed.
send-boot-continue = Continue anyway
send-boot-step-storage = Browser storage is available
send-boot-step-first-party-cookie = This site can set cookies
send-boot-step-backend = { -send-brand-short } server is reachable
send-boot-step-cross-site-cookie = { -send-brand-short } server cookies are accepted
# The main app finished loading.
send-boot-step-app = Application loaded
# localStorage and sessionStorage are technical names; do not translate them.
send-boot-detail-storage-ok = localStorage and sessionStorage are readable and writable
send-boot-detail-storage-mismatch = a stored value did not read back
send-boot-detail-cookie-stored = A first-party cookie was stored
send-boot-detail-cookie-dropped = The browser silently dropped a first-party cookie
# { $origin } is the server address.
send-boot-detail-backend-reached = Reached { $origin }
# { $origin } is the server address, { $status } an HTTP status code such as 503.
send-boot-detail-backend-status = { $origin } answered HTTP { $status }
send-boot-detail-cross-site-ok = A cookie set by the { -send-brand-short } server came back on the next request
send-boot-detail-cross-site-blocked = The { -send-brand-short } server set a cookie, but the browser did not send it back
send-boot-detail-cross-site-unknown = Could not tell: the { -send-brand-short } server did not answer the probe

## Shared controls, page titles and leftover errors.

# Screen-reader label of the button that closes a dialog.
send-modal-close = Close
# Screen-reader name of the logo in the header.
send-logo-label = { -send-brand-short }
# Text alternative of the logo above the sign-in form.
send-banner-image = { -send-brand } icon
# Browser tab title of the web app.
send-page-title = { -send-brand-short } – { -thunderbird-brand }
# Window title of the stand-alone settings page.
send-management-page-title = { -send-brand } Settings
# Share link page when the link has no files left.
send-download-link-inactive = This link is no longer active. Please reach out to the sender for a new download link.
send-upload-error-storage-exceeded = You have exceeded your storage limit. Please remove files to continue uploading. Try reopening this page after freeing up space.
send-upload-error-suspicious-alert = Warning: This file has been reported as suspicious. You cannot upload it. If you believe this is an error, please contact support.
send-upload-error-suspicious = Suspicious file detected
send-download-error-suspicious = File has been reported as suspicious
send-share-error-reported = Cannot create a share link for this folder because it contains files that have been reported for abuse.
send-upload-error-no-files = No files to upload. Please attach your files again.
# Progress text while the file’s checksum is computed.
send-upload-hashing = Hashing file
# { $percent } is a number from 0 to 100.
send-upload-hashing-percent = Hashing file ({ $percent }%)
# Progress title.
send-upload-progress-encrypting = Encrypting file
# Progress title.
send-upload-progress-uploading = Uploading file
# { $count } is the number of attempts.
send-upload-error-retries =
    { $count ->
        [one] Upload failed for { $fileName } after { $count } attempt
       *[other] Upload failed for { $fileName } after { $count } attempts
    }
# Same, for one part of a large file. { $part } is the part number.
send-upload-error-retries-part =
    { $count ->
        [one] Upload failed for { $fileName } after { $count } attempt (part { $part })
       *[other] Upload failed for { $fileName } after { $count } attempts (part { $part })
    }

## Encryption key restore and reset errors, printable key backup.

send-keys-restore-incorrect = Passphrase is incorrect
send-keys-restore-not-retrieved = Could not retrieve backup from the server.
send-keys-restore-complete = ✅ Restore complete
send-keys-restore-failed = ⛔️ Could not restore keys. Please make sure your backup phrase is correct.
# { $error } is the technical reason.
send-keys-reset-error-failed = Could not reset your encryption key: { $error }
# { $error } is the technical reason.
send-keys-reset-error-not-saved = Your encryption key was reset, but it could not be saved on this device ({ $error }). Write down the recovery phrase shown and use it to restore access.
# { $error } is the technical reason.
send-keys-backup-error-not-saved = Could not finish saving your recovery key ({ $error }). Keep the phrase shown and try again.
send-key-pdf-title = { -send-brand-short } Secure Key Backup
send-key-pdf-warning = Your encryption key gives you access to your encrypted files.
# The same warning in the plain-text backup file.
send-key-pdf-warning-text = ⚠ IMPORTANT: Your encryption key gives you access to your encrypted files.
send-key-pdf-lose = If you lose your key, you will no longer be able to view or upload files in { -send-brand }.
send-key-pdf-never-stored = Your key is never stored on our servers and cannot be recovered.
send-key-pdf-new-device = When you sign in on a new device or your session ends, you’ll need your key to restore access.
send-key-pdf-instruction = Fill out and save this form, then store it in a safe place you’ll remember.
send-key-pdf-form-title = { -send-brand-short } Encryption Key
# Field label; shown in capitals.
send-key-pdf-account-label = { -thundermail-brand } account
# Field label; shown in capitals.
send-key-pdf-key-label = { -send-brand-short } encryption key
# Label before the creation date.
send-key-pdf-generated = Generated
send-key-pdf-learn-more = Learn more about encryption keys
# Same link in the plain-text backup file. { $url } is the address.
send-key-pdf-learn-more-text = Learn more: { $url }
