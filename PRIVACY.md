# Relay privacy policy

Relay is a browser extension maintained by UrsaCode. This policy covers versions 1.2 and 1.3.

## What Relay accesses

Relay runs on WhatsApp Web, Telegram Web and Discord. It reads selected text on these sites. On WhatsApp Web it also accesses the active chat title, displayed message text and composer drafts to provide translation, previews and per-chat preferences. The extension inserts results into the page, where scripts running on the site may be able to read them. Using a translated draft replaces the text in your composer. You decide whether to send it.

## Translation and third parties

By default, translation and language detection use Chrome's on-device models. Chrome may download language packs. Relay does not automatically switch to a remote provider.

If you choose a hosted engine and grant site access, Relay sends text and language settings directly to the selected service. Depending on your settings, this can include selected text, visible incoming or sent messages, unsent drafts during live previews, the last incoming message for reply language detection and text entered in Quick translate. These requests are outside the chat's encryption. The provider receives network information such as your IP address and, where applicable, your API key and model choice.

| Engine | Destination |
| --- | --- |
| [Google Translate](https://policies.google.com/privacy) | `translate.googleapis.com` |
| [Gemini](https://ai.google.dev/gemini-api/terms) | `generativelanguage.googleapis.com` |
| [ChatGPT via the OpenAI API](https://platform.openai.com/docs/guides/your-data) | `api.openai.com` |
| [DeepL](https://www.deepl.com/privacy) | `api-free.deepl.com` or `api.deepl.com` |

Version 1.2 supports Chrome and Google Translate. Version 1.3 adds Gemini, OpenAI, DeepL and Ollama. Ollama requests go to `http://127.0.0.1:11434` on this computer. Relay checks the installed model list and rejects models marked as remote. Use a trusted local server. Switching to Chrome on device stops new provider requests and removes the previous host permission.

UrsaCode does not operate a translation server, collect analytics, sell data, or use message content for advertising. Listen uses installed local voices.

## Retention and deletion

Relay keeps up to 200 translation requests per page in memory. Reloading the page clears this cache. Preferences, customized chat titles and phrases you explicitly save, including original and translated text, remain in Chrome's local extension storage. Relay does not sync them to a developer account.

Relay stores API keys in Chrome extension session storage, separate from persistent preferences and unavailable to content scripts. Switching engines, restarting Chrome, reloading the extension or selecting **Forget key** clears the active key. Removing the key from Relay does not revoke it with the provider.

Remove individual phrases in Phrasebook. Restore defaults in Chat preferences to delete an override. Uninstalling the extension removes its local extension storage. Removing local data cannot withdraw text already sent to a provider or copied elsewhere.

## Contact

For general questions, [open an issue](https://github.com/UrsaCode/relay/issues/new). For private security or privacy concerns, [contact the maintainers privately](https://github.com/UrsaCode/relay/security/advisories/new). Please omit personal chat content.
