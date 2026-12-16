"""Exercise synthetic WhatsApp composer markup without a signed-in profile."""
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

ext = Path(__file__).resolve().parents[1] / "extension"
url = "https://web.whatsapp.com/"
html = """<meta charset="UTF-8"><style>
footer {position:fixed;bottom:0;left:40px;right:8px;}
[contenteditable] {white-space:pre-wrap;max-height:130px;overflow:auto;}
p {margin:0}
</style>
<div id="main"><header><span title="Practice"></span></header>
<div class="message-in"><span class="selectable-text">https://example.org/abc</span></div>
<footer><div role="textbox" contenteditable="true"></div></footer></div>"""

with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(folder, channel="chromium", headless=True,
        args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    worker.evaluate("""() => {
      self.calls = [];
      self.translate = async ({text}) => {
        calls.push(text);
        return {result:text.toUpperCase(),language:'es'};
      };
      return chrome.storage.local.set({cloud:true, incoming:true});
    }""")
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.set_viewport_size({"width":360,"height":510})
    page.route(url,lambda route:route.fulfill(content_type="text/html",body=html))
    page.goto(url)
    box = page.get_by_role("textbox")
    draft = page.locator(".relay-draft")
    preview = draft.locator("span")
    use = draft.get_by_text("Use translation")
    restore = draft.get_by_text("Restore draft")
    def enter(text):
        box.evaluate(r"""(box,text)=>{
          box.replaceChildren(...text.split('\n').map(line=>{
            const p=document.createElement('p');
            p.dir='auto';
            if (!line) p.append(document.createElement('br'));
            else for (const token of line.split(/(👋)/u)) {
              const span=document.createElement('span');
              if (token==='👋') span.className='emoji';
              span.textContent=token;
              p.append(span);
            }
            return p;
          }));
        }""",text)

    enter("hi")
    expect(draft).to_be_visible()
    expect(page.locator(".relay-line")).to_have_count(0)
    for text in ["", "  ", "👋", "123.45", "https://example.org/a?key=x","a@example.org"]:
        enter(text)
        expect(draft).to_have_count(0)
    assert worker.evaluate("calls.length")==0
    cases = [
        "hi", "x", "hola 👋\n\n   1. ¿Cómo estás?\n   2. شکریہ",
        "مرحبا 🌿\nhello\n\n\n  thanks!", "\n  first \n\n\tsecond\n",
        "\n".join(f"  {i}. línea {i} with numbers 12345" for i in range(1,86)),
        "a"*3599+"👩🏽‍💻"+"b"*4500, "long paragraph   "*700,
        "\n".join(f"item {i}" for i in range(201)),
        "字"*7000+"end", "go\nhttps://example.org/abc\nabc@example.org\nhome",
    ]
    for sample in cases:
        enter(sample)
        draft.get_by_text("Translate draft").click()
        expect(use).to_be_visible()
        expected = sample.upper().replace('HTTPS://EXAMPLE.ORG/ABC','https://example.org/abc').replace(
            'ABC@EXAMPLE.ORG','abc@example.org')
        assert preview.text_content()==expected, len(sample)
        assert use.evaluate("""e=>{
          const r=e.getBoundingClientRect();
          return r.left>=0 && r.right<=innerWidth && r.top>=0 &&
            r.bottom<=document.querySelector('footer').getBoundingClientRect().top &&
            document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;
        }""")
    calls = worker.evaluate("calls")
    assert all(len(c.encode("utf-16-le"))<=7200 and len(c.split('\n'))<=50 for c in calls)
    assert not any("example.org" in c for c in calls)
    assert any(c.startswith("👩🏽‍💻") for c in calls)
    enter(cases[2])
    draft.get_by_text("Translate draft").click()
    use.click()
    expect(restore).to_be_visible()
    restore.click()
    expect(restore).to_have_count(0)
    draft.get_by_text("Translate draft").click()
    expect(use).to_be_visible()
    assert preview.text_content()==cases[2].upper(), repr(preview.text_content())
    enter("original")
    draft.get_by_text("Translate draft").click()
    use.click()
    expect(box).to_have_text("ORIGINAL")
    restore.click()
    expect(box).to_have_text("original")
    expect(restore).to_have_count(0)
    draft.get_by_text("Translate draft").click()
    use.click()
    expect(restore).to_be_visible()
    enter("later edit")
    expect(restore).to_have_count(0)
    expect(box).to_have_text("later edit")
    worker.evaluate("chrome.storage.local.set({live:true})")
    enter("live example")
    expect(preview).to_have_text("LIVE EXAMPLE")
    use.click()
    expect(restore).to_be_visible()
    page.wait_for_timeout(950)
    expect(restore).to_be_visible()
    assert worker.evaluate("calls.includes('LIVE EXAMPLE')") is False
    print("Draft layout, chunking, mixed scripts, link skipping, restore and live previews passed")
    ctx.close()
