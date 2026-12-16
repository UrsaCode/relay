"""Exercise real MV3 invalidation and a provider change in a throwaway profile."""
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ext = Path(__file__).resolve().parents[1] / "extension"
url = "https://web.whatsapp.com/"
chat = """<div id="main"><div class="message-in">
<span class="selectable-text">Hola</span></div>
<footer><div contenteditable="true">Unsaved test draft</div></footer></div>"""

with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(
        folder, channel="chromium", headless=True, offline=True,
        args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"],
    )
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    worker.evaluate("""() => {
        self.translate = async () => ({result:'Hello', language:'es'});
        return chrome.storage.local.set({cloud:true,inline:true,incoming:true});
    }""")
    page = ctx.new_page()
    page.route(url, lambda route: route.fulfill(content_type="text/html",body=chat))
    page.goto(url)
    expect(page.locator('.relay-replacement')).to_have_text('Hello')
    dashboard = ctx.new_page()
    dashboard_url = worker.url.replace('worker.js','dashboard.html#translate')
    dashboard.goto(dashboard_url)
    worker.evaluate("""() => {
      self.translate = () => new Promise(resolve => {self.finish = resolve});
    }""")
    dashboard.locator('#original').fill('A synthetic phrase')
    dashboard.locator('#run').click()
    expect(dashboard.locator('#run')).to_be_disabled()
    worker.evaluate("chrome.storage.local.set({cloud:false,incoming:false})")
    expect(dashboard.locator('#run')).to_be_enabled()
    worker.evaluate("self.finish({result:'Stale answer',language:'en'})")
    expect(page.locator('.relay-replacement')).to_have_count(0)
    expect(dashboard.locator('#result')).to_be_empty()
    page.bring_to_front()
    # An updated worker may stay asleep until the next extension request.
    worker.evaluate("() => {setTimeout(()=>chrome.runtime.reload(),50)}")
    page.evaluate("""() => {
      const timer = setInterval(() => {
        if (document.querySelector('.relay-reconnect')) clearInterval(timer);
        else document.querySelector('#main').append(document.createElement('p'));
      }, 200);
    }""")
    expect(page.get_by_role('button',name='Reload tab')).to_be_visible(timeout=12000)
    expect(page.locator('[contenteditable]')).to_have_text('Unsaved test draft')
    expect(page.locator('.selectable-text')).to_be_visible()
    expect(page.locator('.relay-line')).to_have_count(0)
    # Chromium can unload command-line extensions permanently on runtime.reload().
    # The old tab must navigate even when the replacement is not installed.
    with page.expect_navigation():
        page.get_by_role('button',name='Reload tab').click()
    expect(page.locator('.selectable-text')).to_have_text('Hola')
    expect(page.locator('.relay-reconnect')).to_have_count(0)
    print("Provider switch and extension reload passed")
    ctx.close()
