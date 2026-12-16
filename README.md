# Relay

Translate WhatsApp Web conversations in place. Write a reply in your own language, check the translation, then decide what to send.

[Download Relay](https://github.com/UrsaCode/relay/releases/latest/download/relay.zip) · [Install](#install-in-chrome) · [Privacy](PRIVACY.md) · [Contribute](CONTRIBUTING.md)

![A fictional hiking group exchanges messages in Spanish. Relay shows English translations and a Spanish reply preview above an unsent English draft.](previews/conversation.png)

*A fictional conversation rendered offline with Relay’s controls and sample translations. [Recreate the preview](CONTRIBUTING.md#preview-a-fictional-conversation).*

<img src="previews/popup.png" width="320" align="right" alt="Relay popup with separate reading and reply languages, automatic translation and inline display options">

## What you can do

**Read in your language.** Translate one message at a time or automatically translate incoming and sent messages. Keep both versions visible or replace the original on your screen. **Show original** switches back.

**Keep the conversation readable.** Quoted replies stay above the message. Expand long messages with WhatsApp’s own **Read more** button. Relay preserves line breaks, lists, indentation and supported emphasis.

**Set preferences for each chat.** Read in English, reply in Spanish and pause translation for a group that already speaks your language.

**Save useful phrases.** Search either language, copy a translation or listen with an installed voice.

Relay runs on-device by default. There’s no Relay account, subscription, analytics or built-in message quota.

<br clear="right">

## Install in Chrome

1. [Download relay.zip](https://github.com/UrsaCode/relay/releases/latest/download/relay.zip) and extract it to a folder you plan to keep.
2. Open `chrome://extensions` in desktop Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`. If you cloned the repository or downloaded GitHub’s source archive, select the `extension` folder instead.
4. Pin **Relay** from Chrome’s extensions menu. Reload open [WhatsApp Web](https://web.whatsapp.com/), [Telegram Web](https://web.telegram.org/) or [Discord](https://discord.com/app) tabs.
5. Open a WhatsApp conversation and click **Translate** under a message. Chrome may need to download a language pack the first time.

**To update an unpacked installation**, extract the new release over the same folder, click the reload icon on Relay’s extension card and refresh your chat tabs. Keep the same installation to retain preferences and saved phrases.

## Set up a conversation

For example, if a friend writes in Spanish and you want to read in English, try these settings.

| Control | Example | What it does |
| --- | --- | --- |
| Read messages in | English | Displays English translations of messages and selected text. |
| Write replies in | Spanish | Translates your draft into Spanish. You can also match the last incoming message. |
| Source language | Auto-detect | Identifies the original language. Choose it manually for ambiguous text. |
| Translate incoming messages | On | Translates messages as they enter view, including older messages as you scroll. |
| Replace original text inline | On | Shows the translation in place of the original on your screen. |

Choose **This chat** in the popup to override your defaults. **All chats** changes your defaults. Relay identifies chats by visible title. Identical names share overrides and renamed chats may lose their match. In a group, **Match last incoming** uses the most recent loaded incoming text, which may be from another participant.

### Send a reply

Type in the WhatsApp composer and click **Translate draft** or turn on **Preview replies as I type**. Review the result, click **Use translation**, then send it yourself. Pressing Enter before applying the preview sends your original draft. Replacement inserts plain text, so check mentions and formatting.

### Translate selected text

Select text with the mouse and click **Translate selection** on WhatsApp Web, Telegram Web or Discord. Automatic conversation translation, inline replacement and draft previews are WhatsApp features.

## Dashboard

Open **Relay > Dashboard** to manage chat overrides, search the phrasebook or translate outside a conversation. In **Quick translate**, press Ctrl+Enter to translate. A timing label shows whether the result came from your device, Google or the cache.

![Relay dashboard showing language preferences and translation controls](previews/dashboard.png)

## Privacy and permissions

**On-device translation is the default.** Relay uses Chrome’s language detector and translator. Installed packs can work offline. Availability depends on the browser, device and language pair. The menu lists over 100 language choices across engines. Relay never switches to Google automatically.

| Access | Purpose |
| --- | --- |
| WhatsApp Web, Telegram Web and Discord | Read displayed text and insert translation controls. Page scripts may see translations placed on the page. |
| Local extension storage | Save preferences, customized chat titles and phrases you explicitly save, including both source and translated text. |
| Optional access to `translate.googleapis.com` | Translate text when you enable **Use Google Translate** and grant permission. |

**Google mode sends text to Google outside the encrypted chat.** Depending on settings this includes visible messages, selected text, unsent drafts, live previews and the last incoming message for language matching. The endpoint is unofficial and may change, fail or impose limits. Disabling the option removes its host permission. Requests already sent cannot be recalled.

Relay caches up to 200 translation requests per page in memory. Reloading clears the cache. Use **Phrasebook > Remove** to delete a phrase and **Chat preferences > Restore defaults** to remove an override. Read the [privacy policy](PRIVACY.md) for details.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| No controls appear | Reload the chat tab, check Relay is active and make sure the chat is not paused. On Telegram and Discord, select text first. |
| Relay disconnected or “Extension context invalidated” | Save any unsent draft and reload the chat tab. Older tabs may still have a previous copy of Relay after an extension update. Changing engines will not reconnect that tab. |
| Local translation unavailable | Try another language pair in an up-to-date desktop Chrome. Click **Retry** to start a required download. |
| A message looks incomplete | Expand **Read more**. Relay can only translate text WhatsApp has loaded. |
| Short phrases translate poorly | Set the source language manually. Slang, mixed languages and emphasis boundaries can affect phrasing. |
| No audio | Install a local voice for that language. |
| Google returns an error | Check the permission and connection, retry later or switch to a supported on-device language pair. |

Relay handles text. It does not transcribe voice messages or translate files or images. Chat site updates can change the markup Relay relies on. [Report a bug](https://github.com/UrsaCode/relay/issues/new/choose) with a synthetic example and omit private messages and contact details.

## Get involved

New here? Try a [first contribution](docs/first-contribution.md), [report a translation problem](https://github.com/UrsaCode/relay/issues/new?template=02-translation.yml) or [ask for help](SUPPORT.md). You can test the extension with fictional conversations without connecting a personal account.

Read the [contribution guide](CONTRIBUTING.md) and [community guidelines](CODE_OF_CONDUCT.md). Please use [private reporting](SECURITY.md) for security or privacy vulnerabilities.

## Development

The extension is plain JavaScript, HTML and CSS using Manifest V3. There is no build step or runtime package installation.

```sh
git clone https://github.com/UrsaCode/relay.git
cd relay
python -m pip install -r requirements-dev.txt
python -m playwright install chromium --no-shell
python tests/smoke.py
python tests/dashboard.py
python tests/reload.py
```

See [Contributing](CONTRIBUTING.md) for project layout, optional integration checks and release packaging. Report sensitive bugs through [private vulnerability reporting](SECURITY.md).

## License

[MIT](LICENSE). Relay is an independent project from UrsaCode. It is unaffiliated with WhatsApp, Meta, Telegram, Discord and Google.
