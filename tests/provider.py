import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

with TemporaryDirectory(ignore_cleanup_errors=True) as folder, sync_playwright() as p:
    ext = Path(folder) / "extension"
    shutil.copytree(Path(__file__).resolve().parents[1] / "extension", ext)
    # Pregrant the provider only in this throwaway test profile.
    manifest = ext / "manifest.json"
    data = json.loads(manifest.read_text(encoding="utf-8-sig"))
    data["host_permissions"] = [data.pop("optional_host_permissions")[0]]
    manifest.write_text(json.dumps(data))
    ctx = p.chromium.launch_persistent_context(Path(folder)/"profile", channel="chromium",
        headless=True, args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    page = ctx.new_page()
    page.route("https://web.whatsapp.com/**", lambda route: route.fulfill(content_type="text/html",
        body='<div id="main"><div class="message-in"><span class="selectable-text copyable-text">Hola mundo</span></div></div>'))
    page.goto("https://web.whatsapp.com/")
    page.locator(".relay-line button").click()
    page.wait_for_timeout(800)
    print("Local engine:",page.locator(".relay-line").inner_text())
    worker.evaluate("chrome.storage.local.set({cloud:true,incoming:true})")
    expect(page.locator(".relay-line span")).to_have_text("Hello world",ignore_case=True,timeout=18000)
    print("Google translation passed")
    ctx.close()
