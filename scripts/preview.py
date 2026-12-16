"""Render a fictional chat with the unpacked extension and fixed translations."""
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"
URL = "https://web.whatsapp.com/"
REPLIES = {
    "¿Nos vemos a las nueve en el puente?": "Shall we meet at the bridge at nine?",
    "¿Quién trae el mapa?": "Who’s bringing the map?",
    "I have the map. See you there!": "Tengo el mapa. ¡Nos vemos allí!",
}


def main():
    with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            folder, channel="chromium", headless=True, offline=True,
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"],
            viewport={"width": 900, "height": 600}, device_scale_factor=2,
        )
        worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        # Use the same translation message path as the smoke test. No host permission.
        worker.evaluate("""translations => {
            self.translate = async ({text, to}) => ({
                result: translations[text], language: to === 'en' ? 'es' : 'en'
            });
            return chrome.storage.local.set({cloud:true, incoming:true, live:true});
        }""", REPLIES)
        page = ctx.new_page()
        page.route(URL, lambda route: route.fulfill(
            path=ROOT / "tests/fixtures/conversation.html", content_type="text/html; charset=utf-8"
        ))
        page.goto(URL)
        expect(page.locator(".relay-line span")).to_have_text(list(REPLIES.values())[:2])
        draft = page.locator(".relay-draft")
        expect(draft.locator("span")).to_have_text(list(REPLIES.values())[-1])
        assert page.locator("article").last.bounding_box()["y"] + page.locator("article").last.bounding_box()["height"] < draft.bounding_box()["y"]
        page.screenshot(path=ROOT / "previews/conversation.png")
        ctx.close()


if __name__ == "__main__":
    main()
