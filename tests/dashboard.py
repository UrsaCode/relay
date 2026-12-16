import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
ext = root / "extension"
out = root / "previews"
def preview(page, name):
    if os.environ.get("RELAY_UPDATE_PREVIEWS") == "1":
        out.mkdir(exist_ok=True)
        page.screenshot(path=out/name, full_page=True)

with TemporaryDirectory(ignore_cleanup_errors=True) as profile, sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(profile, channel="chromium", headless=True,
        args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    page = ctx.new_page()
    page.set_default_timeout(45000)
    page.set_viewport_size({"width":372,"height":600})
    page.goto(worker.url.replace("worker.js","popup.html"))
    expect(page.locator('#read')).to_have_value('en')
    if os.environ.get('RELAY_UPDATE_PREVIEWS') == '1':
        out.mkdir(exist_ok=True)
        page.locator('body').screenshot(path=out/'popup.png')
    assert page.locator('body').bounding_box()['height'] <= 600
    page.locator('#reply').select_option('en')
    expect(page.locator('#reply')).to_have_value('en')
    page.locator('#reply').select_option('es')
    expect(page.locator('#read')).to_have_value('en')
    page.set_viewport_size({"width":1200,"height":860})
    page.goto(worker.url.replace("worker.js","dashboard.html"))
    expect(page.locator('#read')).to_have_value('en')
    preview(page,'dashboard.png')
    page.locator("#provider").select_option("gemini")
    expect(page.locator("#choice")).to_have_value("gemini")
    expect(page.locator("#apiKey")).to_be_visible()
    preview(page,'engines.png')
    page.locator('a[href="#settings"]').click()
    expect(page.locator("#provider")).to_have_value("local")
    worker.evaluate("""() => {
      self.translate = async ({text,to})=>({result:'Hello',language:'es'});
      return chrome.storage.local.set({cloud:true,profiles:{'chat:Test':{paused:true}}});
    }""")
    page.get_by_text("Quick translate",exact=True).first.click()
    page.locator('#original').fill('Hola')
    page.locator('#run').click()
    expect(page.locator('#result')).to_have_text('Hello')
    page.locator('#save').click()
    page.locator('a[href="#book"]').click()
    expect(page.locator('article:visible strong')).to_have_text('Hello')
    page.locator('#search').fill('abc')
    expect(page.locator('#phrases')).to_contain_text('No matching')
    page.locator('#search').fill('Hola')
    page.get_by_text('Remove',exact=True).click()
    page.locator('#search').fill('')
    expect(page.locator('#phrases')).to_contain_text('empty')
    tab = ctx.new_page()
    tab.route('https://web.whatsapp.com/**',lambda r:r.fulfill(content_type='text/html',body='<div id="main"><header><span title="Test">Test</span></header><div role="row" data-id="business1"><div data-testid="msg-container"><div data-pre-plain-text=""><span class="selectable-text copyable-text">Hola</span></div></div></div></div>'))
    tab.goto('https://web.whatsapp.com/')
    tab.wait_for_timeout(400)
    expect(tab.locator('.relay-line')).to_have_count(0)
    tab.locator('header span').evaluate("el=>el.title='Another'")
    expect(tab.locator('.relay-line')).to_have_count(1)
    tab.locator('header span').evaluate("el=>el.title='Test'")
    expect(tab.locator('.relay-line')).to_have_count(0)
    page.locator('a[href="#chat"]').click()
    page.get_by_text('Restore defaults').click()
    expect(tab.locator('.relay-line')).to_have_count(1)
    page.locator('a[href="#settings"]').click()
    page.locator('#inline').check()
    tab.locator('[data-id=business1]').evaluate("""row => {
      row.innerHTML = '<div data-pre-plain-text=""><div data-testid="quoted-message" role="button">Previous message</div><span class="selectable-text">Hola</span> <span role="button" data-testid="read-more">Read more</span></div>';
      const link = row.querySelector('[data-testid=read-more]');
      window.originalLink = link;
      link.onclick = () => {
        row.querySelector('.selectable-text').textContent='Hola mundo';
        link.remove();
      };
    }""")
    worker.evaluate("""() => { self.translate = async ({text})=>({result:text === 'Hola mundo'?'Hello world':'Hello', language:'es'}); }""")
    tab.get_by_text('⇄ Translate',exact=True).click()
    expect(tab.locator('.relay-replacement')).to_have_text('Hello')
    expect(tab.locator('.selectable-text')).to_be_hidden()
    link = tab.get_by_text('Read more',exact=True)
    expect(link).to_be_visible()
    assert link.evaluate("el=>el===window.originalLink")
    quote = tab.get_by_text('Previous message',exact=True)
    expect(quote).to_be_visible()
    translated = tab.locator('.relay-replacement')
    assert quote.bounding_box()['y'] < translated.bounding_box()['y']
    assert abs(link.bounding_box()['y'] - translated.bounding_box()['y']) < 6
    assert link.bounding_box()['x'] > translated.bounding_box()['x']
    link.click()
    expect(tab.locator('.relay-replacement')).to_have_text('Hello world')
    tab.get_by_text('Show original').click()
    expect(tab.locator('.selectable-text')).to_be_visible()
    expect(tab.locator('.selectable-text')).to_have_text('Hola mundo')
    expect(tab.locator('[data-relay-mask]')).to_have_count(0)
    tab.get_by_text('⇄ Translate',exact=True).click()
    expect(tab.locator('.relay-replacement')).to_have_count(1)
    page.locator('#inline').uncheck()
    expect(tab.locator('.relay-replacement')).to_have_count(0)
    expect(tab.locator('.selectable-text')).to_be_visible()
    worker.evaluate("""() => { self.translate = async ({text})=>({result:text.toUpperCase(),language:'es'}); }""")
    tab.locator('.selectable-text').evaluate("""el => {
      el.innerHTML='<strong>heading</strong><br><em>words</em> and <s>removed</s> <code>KeepMe()</code>';
    }""")
    tab.wait_for_timeout(180)
    tab.get_by_text('⇄ Translate',exact=True).click()
    for tag,text in [('strong','HEADING'),('em','WORDS'),('s','REMOVED'),('code','KeepMe()')]:
        expect(tab.locator('.relay-line '+tag)).to_have_text(text)
    page.locator('#inline').check()
    expect(tab.locator('.relay-line strong')).to_have_count(0)
    tab.get_by_text('⇄ Translate',exact=True).click()
    expect(tab.locator('.relay-replacement strong')).to_have_text('HEADING')
    expect(tab.locator('.relay-replacement code')).to_have_text('KeepMe()')
    # A real WhatsApp caption has a quoted sibling, one span per line,
    # a native expansion button and an extra copy of the time for spacing.
    for inline in [True, False]:
        page.locator('#inline').set_checked(inline)
        tab.locator('[data-id=business1]').evaluate(r"""row => {
          row.innerHTML = '<div data-testid="msg-container"><div data-pre-plain-text=""></div><div data-testid="msg-meta">5:12 pm</div></div>';
          const part = row.querySelector('[data-pre-plain-text]');
          const render = expanded => {
            part.innerHTML = '<div><div data-testid="quoted-message"><span class="selectable-text">Earlier reply</span></div></div>' +
              '<div><span data-testid="selectable-text" class="selectable-text"><span>hello <img alt="👋" data-testid="selectable-text">\n</span><span>\n</span>' +
              '<span><strong data-testid="selectable-text">plans</strong>\n</span><span>  1. meet at 5:12 pm' +
              (expanded ? ' tomorrow\n</span><span>  2. bring water</span></span>' :
                '…</span></span> <div role="button" data-testid="caption-read-more-button">Read more</div>') +
              '<span><span><span></span><span>5:12 pm</span></span></span></div>';
          };
          render(false);
          window.originalLink = row.querySelector('[data-testid="caption-read-more-button"]');
          window.originalLink.onclick = () => render(true);
        }""")
        tab.get_by_text('⇄ Translate',exact=True).click()
        output = tab.locator('.relay-replacement' if inline else '.relay-line > span')
        expect(output).to_contain_text('PLANS')
        assert output.text_content() == 'HELLO 👋\n\nPLANS\n  1. MEET AT 5:12 PM…', repr(output.text_content())
        expect(output.locator('strong')).to_have_text('PLANS')
        expect(tab.get_by_text('Earlier reply')).to_be_visible()
        link = tab.get_by_test_id('caption-read-more-button')
        assert link.evaluate("el=>el===window.originalLink")
        if inline:
            assert output.evaluate("el=>!!(el.compareDocumentPosition(window.originalLink)&Node.DOCUMENT_POSITION_FOLLOWING)")
        await_text = 'HELLO 👋\n\nPLANS\n  1. MEET AT 5:12 PM TOMORROW\n  2. BRING WATER'
        link.click()
        expect(output).to_contain_text('BRING WATER')
        assert output.text_content() == await_text
        expect(tab.get_by_test_id('msg-meta')).to_have_text('5:12 pm')
        tab.get_by_text('Show original' if inline else 'Hide',exact=True).click()
        expect(output).to_have_count(0)
        expect(tab.get_by_text('Earlier reply')).to_be_visible()
    # Opaque message IDs, a returned quote and localized delivery indicators.
    tab.locator('#main').evaluate("""main => {
      const bubble = (id,sender,body,meta='',quote='') =>
        '<div role="row"><div data-id="'+id+'"><div data-testid="msg-container">' +
        '<span aria-label="'+sender+'"></span><div data-pre-plain-text="">' + quote +
        '<div><span data-testid="selectable-text" class="selectable-text">'+body+'</span>' +
        '<span><span>6:02 pm</span></span></div></div><div data-testid="msg-meta">6:02 pm'+meta+
        '</div></div></div></div>';
      main.querySelector('[data-id=business1]').outerHTML =
        bubble('one','You:','sent by me') +
        bubble('two','Moi :','read receipt','<span aria-label=" Lu "><svg><title>wds-ic-read</title></svg></span>') +
        bubble('three','','sent receipt','<span aria-label=" Delivered "></span>') +
        bubble('four','Friend:','returned text','',
          '<div><div data-testid="quoted-message"><span aria-label="You:">sent by me</span>' +
          '<span data-icon="msg-dblcheck"></span></div></div>');
    }""")
    page.locator('#incoming').check()
    expect(tab.locator('[data-id=four] .relay-line > span')).to_have_text('RETURNED TEXT')
    for key in ['one','two','three']:
        expect(tab.locator(f'[data-id={key}] .relay-line button')).to_have_text('⇄ Translate')
    page.locator('#incoming').uncheck()
    page.locator('#outgoing').check()
    for key,expected in [('one','SENT BY ME'),('two','READ RECEIPT'),('three','SENT RECEIPT')]:
        expect(tab.locator(f'[data-id={key}] .relay-line > span')).to_have_text(expected)
    expect(tab.locator('[data-id=four] .relay-line button')).to_have_text('⇄ Translate')
    print("Dashboard, phrasebook, chat scope, inline expansion, restore and message direction passed")
    ctx.close()
