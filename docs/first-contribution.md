# First contributions

Choose a small change below or check [open issues for newcomers](https://github.com/UrsaCode/relay/labels/good%20first%20issue). These examples are starting points. Search the [issue tracker](https://github.com/UrsaCode/relay/issues) and current code first in case someone has already finished one.

## Improve the guide without writing code

Try the unpacked installation instructions in a clean Chrome profile. Document a step that was confusing on your operating system. A useful change tells a reader exactly which folder to select and how to recognize a successful install. No chat login is needed to open the dashboard.

## Add a right-to-left example

Use the stubbed provider in [the dashboard tests](../tests/dashboard.py). Return a fictional Arabic or Urdu phrase containing a number, then verify that Quick translate and Phrasebook keep the text intact and let Chrome choose its direction. Do not require a language pack or network request.

## Make voice errors easier to understand

Look at `speak` in [popup.js](../extension/popup.js). Replace the blocking missing-voice alert with an accessible inline hint beside the relevant control. Check Quick translate and Phrasebook with no matching local voice. The message should be announced, keyboard focus should stay on the button and Relay should never fall back to a network voice.

## Test a formatting edge case

Extend [the synthetic chat test](../tests/smoke.py) with a numbered list that resets a number using an HTML list item’s value. Verify the exact translated text, including line breaks and the number following the reset. Keep the example minimal and fictional.

For setup and review steps see [Contributing](../CONTRIBUTING.md).
