from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

ext = Path(__file__).resolve().parents[1] / "extension"
html = """
<div id="main">
<div class="message-in"><div class="copyable-text" data-pre-plain-text=""><span class="selectable-text">Hola amigo</span></div></div>
<div class="message-out"><span class="selectable-text copyable-text">Bonjour</span></div>
<footer style="margin-top:300px"><div contenteditable="true"></div></footer>
</div>
"""
with TemporaryDirectory(ignore_cleanup_errors=True) as profile, sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(profile, channel="chromium", headless=True,
        args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    popup = ctx.new_page()
    popup.set_default_navigation_timeout(60000)
    popup.goto(worker.url.replace("worker.js","popup.html"))
    expect(popup.locator("#read")).to_have_value("en")
    assert popup.locator("#read option").count() > 100
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.route("https://web.whatsapp.com/**", lambda route: route.fulfill(content_type="text/html",body=html))
    page.goto("https://web.whatsapp.com/")
    expect(page.locator(".relay-line")).to_have_count(2)
    print("Local APIs:", page.evaluate("() => [typeof Translator, typeof LanguageDetector]"))
    worker.evaluate("""() => {
      self.calls = [];
      self.translate = async ({text, to}) => {
        calls.push(text);
        await new Promise(resolve => setTimeout(resolve,200));
        return {result:to+' '+text, language:'es'};
      };
      return chrome.storage.local.set({cloud:true});
    }""")
    popup.reload()
    popup.locator("#incoming").check()
    expect(page.locator(".message-in .relay-line span")).to_have_text("en Hola amigo")
    page.locator(".message-out button").click()
    expect(page.locator(".message-out .relay-line span")).to_have_text("en Bonjour")
    popup.locator("#outgoing").check()
    popup.locator("#live").check()
    popup.locator("#reply").select_option("auto")
    expect(page.locator(".message-out .relay-line span")).to_have_text("en Bonjour")
    box = page.locator("[contenteditable]")
    box.fill("old draft")
    expect(page.locator(".relay-draft span")).to_have_text("Translating...")
    box.fill("new draft")
    expect(page.locator(".relay-draft span")).to_have_text("es new draft")
    page.get_by_text("Use translation").click()
    expect(box).to_have_text("es new draft")
    page.locator(".message-in .selectable-text").evaluate("(el)=>el.textContent='Edited'")
    expect(page.locator(".message-in .relay-line span")).to_have_text("en Edited")
    page.locator("#main").evaluate("""main => {
        const row = main.querySelector('.message-in').cloneNode(true);
        row.querySelector('.relay-line').remove();
        row.querySelector('span').textContent = 'New message';
        main.prepend(row);
    }""")
    expect(page.locator(".message-in .relay-line span").first).to_have_text("en New message")
    page.locator('#main').evaluate('''main => {
      main.insertAdjacentHTML('afterbegin', `<div data-id="business" role="row">
        <div data-testid="msg-container">
          <div data-testid="quoted-message"><span class="selectable-text">Quoted text</span></div>
          <div data-pre-plain-text=""><p><strong class="selectable-text">1. Updates</strong><br>Check the list.</p>
          <p><strong class="selectable-text">2. Numbers</strong><br>Use 36 entries.</p>
          <p><strong class="selectable-text">3. Seats</strong><br>Search by seats.</p>
          <p><strong class="selectable-text">4. Yandex</strong><br>Leave the tag in place.</p>
          <span data-testid="msg-meta">11:47</span></div>
        </div></div>`);
    }''')
    full = page.locator('[data-id="business"] .relay-line')
    expect(full).to_have_count(1)
    expect(full.locator('span')).to_have_text('1. en Updates Check the list. 2. Numbers Use 36 entries. 3. Seats Search by seats. 4. Yandex Leave the tag in place.')
    assert full.locator('span').text_content() == (
        '1. en Updates\nCheck the list.\n2. Numbers\nUse 36 entries.\n'
        '3. Seats\nSearch by seats.\n4. Yandex\nLeave the tag in place.')
    # Force the provider to flatten a batch so the per-line fallback runs.
    worker.evaluate("""() => {
      self.translate = async ({text}) => ({result:text.toUpperCase().replace(/\\s+/g,' '),language:'es'});
    }""")
    page.locator('#main').evaluate(r"""main => {
      main.insertAdjacentHTML('afterbegin', `<div class="message-in" id="formatted"><div data-pre-plain-text=""><div><p>  first line</p><p><br></p><p>\tsecond line<br>    more</p></div><ol start="3"><li>third<ul><li>nested</li></ul></li><li>fourth</li></ol><div>last<br><br><br>  end</div></div></div>`);
    }""")
    formatted = page.locator('#formatted .relay-line')
    expected = '  FIRST LINE\n\n\tSECOND LINE\n    MORE\n3. THIRD\n  - NESTED\n4. FOURTH\nLAST\n\n\n  END'
    expect(formatted.locator('span')).to_have_text(expected)
    assert formatted.locator('span').text_content() == expected
    assert formatted.locator('span').inner_text() == expected
    # Clipboard access is opt-in so normal tests leave the desktop clipboard alone.
    import os
    if os.environ.get('RELAY_TEST_CLIPBOARD') == '1':
        ctx.grant_permissions(['clipboard-read','clipboard-write'],origin='https://web.whatsapp.com')
        page.bring_to_front()
        formatted.get_by_text('Copy',exact=True).click()
        expect(formatted.get_by_text('Copied',exact=True)).to_be_visible()
        assert page.evaluate('navigator.clipboard.readText()').replace('\r\n','\n') == expected
    for host in ("discord.com", "web.telegram.org"):
        tab = ctx.new_page()
        tab.route("https://" + host + "/**",lambda r:r.fulfill(content_type="text/html",body="<p>Hola</p>"))
        tab.goto("https://" + host + "/")
        tab.locator("p").select_text()
        tab.locator("p").dispatch_event("pointerup")
        tab.get_by_text("Translate selection").click(timeout=3000)
        expect(tab.locator(".relay-selection span")).to_have_text("HOLA")
    popup.locator("#enabled").uncheck()
    expect(page.locator(".relay-ui")).to_have_count(0)
    print("PASS",worker.evaluate("calls"))
    ctx.close()
