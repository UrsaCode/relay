# Relay privacy policy

Relay is a browser extension maintained by UrsaCode. This policy covers version 1.2.0.

## What Relay accesses

Relay runs on WhatsApp Web, Telegram Web and Discord. It reads selected text on these sites. On WhatsApp Web it also accesses the active chat title, displayed message text and composer drafts to provide translation, previews and per-chat preferences. The extension inserts results into the page, where scripts running on the site may be able to read them. Using a translated draft replaces the text in your composer. You decide whether to send it.

## Translation and third parties

By default, translation and language detection use Chrome's on-device models. Chrome may download language packs. Relay does not automatically switch to a remote provider.

If you enable Google Translate and grant access to translate.googleapis.com, Relay sends the text being translated and language settings to Google. Depending on your selections, this can include selected text, visible incoming or sent messages, unsent drafts during live previews, the most recent incoming message for reply language detection and text entered in Quick translate. Google receives these requests outside the chat's encryption and can receive network information such as your IP address. See [Google's privacy policy](https://policies.google.com/privacy). Disable Google Translate in Relay to stop new cloud translations and remove the permission.

UrsaCode does not operate a translation server, collect analytics, sell data, or use message content for advertising. Listen uses installed local voices.

## Retention and deletion

Relay keeps up to 200 translation requests per page in memory. Reloading the page clears this cache. Preferences, customized chat titles and phrases you explicitly save, including original and translated text, remain in Chrome's local extension storage. Relay does not sync them to a developer account.

Remove individual phrases in Phrasebook. Restore defaults in Chat preferences to delete an override. Uninstalling the extension removes its local extension storage. Removing local data cannot withdraw text already sent to Google or copied elsewhere.

## Contact

For general questions, [open an issue](https://github.com/UrsaCode/relay/issues/new). For private security or privacy concerns, [contact the maintainers privately](https://github.com/UrsaCode/relay/security/advisories/new). Please omit personal chat content.
