# Contributing to Relay

You can improve Relay by checking an installation step, contributing a synthetic test, reviewing translation examples or changing code. [First contribution ideas](docs/first-contribution.md) include a starting file and a way to check each change. Please follow our [community guidelines](CODE_OF_CONDUCT.md).

## Choose a task

Search [existing issues](https://github.com/UrsaCode/relay/issues) first. If a report matches, add your reproduction there. [Choose an issue form](https://github.com/UrsaCode/relay/issues/new/choose) if the problem is new. Small fixes can go straight to a pull request. For a new translation provider or permission, explain the use case and what leaves the browser before building it.

Open an issue with steps to reproduce, Chrome and Relay versions, the language pair, engine, and expected and actual behavior. Use fictional messages and remove names, phone numbers, account identifiers and notification content from screenshots. Report sensitive problems using [SECURITY.md](SECURITY.md).

## Run locally

Fork [UrsaCode/relay](https://github.com/UrsaCode/relay/fork) into your account. Replace YOUR-USERNAME with your GitHub username.

```sh
git clone https://github.com/YOUR-USERNAME/relay.git
cd relay
git remote add upstream https://github.com/UrsaCode/relay.git
git switch -c fix/short-description
```

Load `extension/` from `chrome://extensions` in developer mode. Use a separate Chrome profile so another Relay installation cannot add duplicate controls. After a change, reload Relay and refresh your chat tab. No bundler or API key is needed.

| Files | Responsibility |
| --- | --- |
| `extension/manifest.json` | Supported sites, permissions and entry points |
| `extension/content.js`, `chat.css` | Message extraction, rendering, selections and draft controls |
| `extension/engine.js`, `worker.js` | Translation, formatting, cache and optional network access |
| `extension/popup.js`, `popup.css`, `settings.js` | Popup, dashboard and preferences |

## Checks

Use Python 3.12. Create a virtual environment with `python -m venv .venv`. Activate it with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in bash. Run the following commands from the project root.

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium --no-shell
python tests/smoke.py
python tests/dashboard.py
python tests/reload.py
python tests/engines.py
python tests/drafts.py
python scripts/check_community.py
```

The browser tests load Relay against synthetic conversations in temporary Chromium profiles. The smoke suite covers message handling, formatting, selections and drafts. The dashboard suite covers preferences, saved phrases and inline rendering. The reload suite exercises a provider switch and a disconnected chat tab. The community check validates issue forms and local documentation links.

Set `RELAY_UPDATE_PREVIEWS=1` when running the dashboard test to refresh popup and dashboard screenshots. The optional `RELAY_TEST_CLIPBOARD=1` smoke test overwrites your clipboard with sample text.

The engine tests simulate provider responses and use fake keys. To test a running local Ollama installation with `gemma3:4b`, run `python tests/engines.py --local`. Keep real keys out of test fixtures, screenshots and logs.

The separate `python tests/provider.py` integration check sends “Hola mundo” to Google from a throwaway profile. Network availability, automated traffic challenges and service limits can affect it. It is excluded from CI.

## Preview a fictional conversation

Run `python scripts/preview.py` after installing Chromium. It writes [the README example](previews/conversation.png) in an offline, temporary browser profile. The chat is a [local fixture](tests/fixtures/conversation.html). All translations come from the script’s fixed dictionary. If you change the messages, update both files, then inspect the image before committing. Never substitute a capture of a real chat.

## Pull requests

Keep changes focused, add a regression test for behavior changes and describe any new data access. Keep cloud translation opt-in, use text nodes for untrusted message content, and never automatically send a draft. Include synthetic screenshots for visible changes.

1. Run the checks that exercise your change. Use `git diff --check` and inspect the files you are about to stage.
2. Stage only your changes, commit them and run `git push -u origin HEAD`.
3. Open a pull request against `UrsaCode/relay:main`. Link the relevant issue and fill out the review template. State which checks ran and which you could not run.
4. If a check fails, open the failing step under **Checks**. Push follow-up changes to the same branch. A maintainer can help if you are unsure how to reproduce a failure.

Leave release version changes and store submissions to maintainers. Contributions are distributed under the project’s [MIT license](LICENSE).

## Packaging

Run `python scripts/package.py` to produce `relay.zip`. The archive contains the tracked extension files with the manifest at the root. Use the same artifact for GitHub Releases and the Chrome Web Store. Match the tag to the version in the manifest.
