# Contributing to Relay

Open an issue with steps to reproduce, Chrome and Relay versions, the language pair, engine, and expected and actual behavior. Use fictional messages and remove names, phone numbers, account identifiers and notification content from screenshots. Report sensitive problems using [SECURITY.md](SECURITY.md).

## Run locally

Clone the repository and load `extension/` from `chrome://extensions` in developer mode. After a change, reload Relay and refresh your chat tab. No bundler or API key is needed.

| Files | Responsibility |
| --- | --- |
| `extension/manifest.json` | Supported sites, permissions and entry points |
| `extension/content.js`, `chat.css` | Message extraction, rendering, selections and draft controls |
| `extension/engine.js`, `worker.js` | Translation, formatting, cache and optional network access |
| `extension/popup.js`, `popup.css`, `settings.js` | Popup, dashboard and preferences |

## Checks

Use Python 3.12 and a virtual environment. Run these commands from the project root.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium --no-shell
python tests/smoke.py
python tests/dashboard.py
```

Both suites load the unpacked extension against synthetic conversations in temporary Chromium profiles. Set `RELAY_UPDATE_PREVIEWS=1` to refresh README screenshots. The optional `RELAY_TEST_CLIPBOARD=1` smoke test overwrites your clipboard with sample text.

The separate `python tests/provider.py` integration check sends “Hola mundo” to Google from a throwaway profile. Network availability, automated traffic challenges and service limits can affect it. It is excluded from CI.

## Pull requests

Keep changes focused, add a regression test for behavior changes and describe any new data access. Keep cloud translation opt-in, use text nodes for untrusted message content, and never automatically send a draft. Include synthetic screenshots for visible changes.

## Packaging

Run `python scripts/package.py` to produce `relay.zip`. The archive contains the tracked extension files with the manifest at the root. Use the same artifact for GitHub Releases and the Chrome Web Store. Match the tag to the version in the manifest.
