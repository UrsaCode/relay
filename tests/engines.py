"""Offline provider checks. Pass --local to exercise an installed Ollama model."""
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

live = "--local" in sys.argv
root = Path(__file__).resolve().parents[1]
with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as p:
    ext = Path(folder)/"extension"
    shutil.copytree(root/"extension", ext)
    manifest = ext/"manifest.json"
    data = json.loads(manifest.read_text())
    allowed = data["optional_host_permissions"]
    if live:
        data["host_permissions"] = ["http://127.0.0.1/*"]
        data.pop("optional_host_permissions")
        manifest.write_text(json.dumps(data))
    ctx = p.chromium.launch_persistent_context(Path(folder)/"profile", channel="chromium",
        headless=True, args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    page = ctx.new_page()
    page.on("pageerror",lambda e: print(e))
    page.goto(worker.url.replace("worker.js","dashboard.html"))
    expect(page.locator("#provider")).to_have_value("local")
    if not live:
        page.evaluate("""() => {
          window.grants = [];
          chrome.permissions.request = async ({origins}) => {
            if (window.deny) return false;
            grants.push(...origins);
            return true;
          };
          chrome.permissions.remove = async ({origins}) => { window.grants = grants.filter(x=>!origins.includes(x)); };
        }""")
        worker.evaluate("""() => {
          chrome.permissions.contains = async ()=>true;
          self.calls = [];
          self.fetch = async (url,opts) => {
            const body = opts.body ? JSON.parse(opts.body) : null;
            calls.push({url,headers:opts.headers,body});
            if (self.fail) return new Response('secret',{status:403});
            const lines = self.short ? ['Hello'] : ['Hello','Goodbye'];
            const text = JSON.stringify({language:'es',lines});
            if (url.endsWith('/tags')) return Response.json({models:[{name:'gemma3:4b'}]});
            if (url.endsWith('/chat')) return Response.json({message:{content:text}});
            if (url.endsWith('/responses')) return Response.json({output:[{type:'message',content:[{type:'output_text',text}]}]});
            if (url.endsWith(':generateContent')) return Response.json({candidates:[{content:{parts:[{text}]}}]});
            if (url.endsWith('/translate')) return Response.json({translations:body.text.map((_,i)=>({text:lines[i%2],detected_source_language:'ES'}))});
            throw Error('Unexpected endpoint');
          };
        }""")
    page.locator("#provider").select_option("ollama")
    expect(page.locator("#choice")).to_have_value("ollama")
    for engine in (["ollama"] if live else ["gemini","openai","deepl","deepl","ollama"]):
        page.locator("#choice").select_option(engine)
        pro = engine == "deepl" and page.evaluate("settings.engine.id==='deepl'")
        if engine != "ollama":
            page.locator("#apiKey").fill("secret" + (":fx" if engine=="deepl" and not pro else ""))
        if engine == "gemini":
            page.evaluate("window.deny=true")
            page.locator("#apply").click()
            expect(page.locator("#feedback")).to_contain_text("declined")
            assert page.evaluate("settings.engine.id") == "local"
            page.evaluate("window.deny=false")
        page.locator("#apply").click()
        expect(page.locator("#feedback")).to_contain_text("Saved")
        expect(page.locator("#apiKey")).to_have_value("")
        assert "secret" not in str(worker.evaluate("chrome.storage.local.get(null)"))
        page.locator('a[href="#translate"]').click()
        page.locator("#original").fill("1. Hola\n\n    2. Adiós")
        page.locator("#run").click()
        result = page.locator("#result")
        if live:
            expect(page.locator("#run")).to_be_enabled(timeout=95000)
            print("Ollama:",result.inner_text())
            assert "hello" in result.inner_text().lower()
            for sample in ["Hola", "¿Cómo estás? 👋", "شكرا جزيلا",
                           "Buenos días.\n\n  1. El tren sale a las nueve.\n  2. Trae tu billete.",
                           "\n".join(f"{i}. El autobús sale a las ocho." for i in range(1,21))]:
                page.locator("#original").fill(sample)
                page.locator("#run").click()
                expect(page.locator("#run")).to_be_enabled(timeout=95000)
                expect(page.locator("#actions")).to_be_visible()
                output = result.text_content()
                assert output != sample and output.count("\n") == sample.count("\n")
                if "👋" in sample:
                    assert "👋" in output
            print("Ollama short phrases, emoji and multiline checks passed")
            break
        expect(result).to_have_text("1. Hello 2. Goodbye")
        assert result.text_content()=="1. Hello\n\n    2. Goodbye"
        call = worker.evaluate("calls.at(-1)")
        origin = page.evaluate("grants")
        assert len(origin)==1 and origin[0] in allowed, (engine,origin)
        assert call["url"].startswith(origin[0][:-2])
        if engine == "openai":
            assert call["headers"]["Authorization"]=="Bearer secret" and not call["body"]["store"]
        elif engine == "gemini":
            assert call["headers"]["x-goog-api-key"]=="secret"
            assert "gemini-3.1-flash-lite" in call["url"]
        elif engine == "deepl":
            assert ("api-free" in call["url"]) != pro
            assert call["body"]["text"]==["Hola","Adiós"] and "source_lang" not in call["body"]
            assert call["headers"]["Authorization"].startswith("DeepL-Auth-Key ")
            assert len(page.evaluate("translate(Array(51).fill('Hola').join('\\n'),'auto','en').then(r=>r.result.split('\\n'))"))==51
        else:
            assert not worker.evaluate("chrome.storage.session.get(null)")
            worker.evaluate("self.short=true")
            count = worker.evaluate("calls.length")
            page.locator("#original").fill("Uno\nDos")
            page.locator("#run").click()
            expect(result).to_contain_text("Incomplete")
            assert worker.evaluate("calls.length")==count+2
        page.locator('a[href="#engines"]').click()
    if not live:
        page.locator("#choice").select_option("openai")
        page.locator("#apiKey").fill("secret")
        page.locator("#apply").click()
        expect(page.locator("#forget")).to_be_visible()
        worker.evaluate("self.fail=true")
        error = page.evaluate("translate('Hola','auto','en').catch(e=>e.message)")
        assert 'denied' in error and 'secret' not in error
        worker.evaluate("chrome.storage.session.clear()")
        assert 'key' in page.evaluate("translate('Hola','auto','en').catch(e=>e.message)")
        page.locator("#forget").click()
        expect(page.locator("#provider")).to_have_value("local")
        assert page.evaluate("grants")==[]
        print("Provider selection, session keys, permissions, formatting and error handling passed")
    ctx.close()
