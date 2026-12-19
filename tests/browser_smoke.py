"""Exercise receipts, dated price changes and safe local edits at the public subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "mealreceipt")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                page.set_default_timeout(5000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                url = f"http://127.0.0.1:{server.server_port}/mealreceipt/"
                page.goto(url + "?meal=rice&area=CA&month=2026-10&portions=5")
                page.wait_for_selector("#app")
                assert "saved" in page.locator("#edition").inner_text()
                assert page.locator("#checkout").inner_text() == "$18.50"
                assert "$4.18" in page.locator("#next").inner_text()
                assert "$9.95" in page.locator("#used").inner_text()
                assert "26" in page.locator("#compareRows tbody tr").last.inner_text()
                assert "24" in page.locator("#compareRows tbody tr").last.inner_text()
                assert "v1458869937" in page.locator("#references").inner_text()
                assert "from=2026-10" in page.locator("#references a").first.get_attribute("href")
                assert page.locator("table th[scope=row]").count() == 8
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.locator("#plus").click()
                assert page.locator("#checkout").inner_text() == "$22.68"
                assert page.locator("#used").inner_text() == "$11.94"
                assert page.locator("#per").inner_text() == "$1.99"
                page.locator("#area").select_option("BC")
                assert page.locator("#checkout").inner_text() == "$22.67"
                page.locator("#otherMonth").select_option("2026-10")
                page.locator("#otherArea").select_option("NS")
                assert "$23.90" in page.locator("#change").inner_text()
                assert "$1.23 more" in page.locator("#change").inner_text()
                page.locator("#otherArea").select_option("NT")
                assert "Missing average" in page.locator("#change").inner_text()
                page.locator("#area").select_option("CA")
                first = page.locator("fieldset").first
                first.get_by_label("In pantry").fill("450")
                assert page.locator("#checkout").inner_text() == "$13.14"
                first.get_by_label("Pack ($)").fill("-1")
                assert page.locator("#save").is_disabled()
                first.get_by_label("Pack ($)").fill("5.00")
                assert page.locator("#checkout").inner_text() == "$13.14"
                assert page.locator("#used").inner_text() == "$10.92"
                page.locator("#reset").click()
                page.locator("#budget").fill("22.67")
                page.locator("#fit").click()
                assert page.locator("#portions").input_value() == "5"
                page.locator("#chart button").nth(2).click()
                assert page.locator("#portions").input_value() == "3"
                with page.expect_download() as event:
                    page.locator("#save").click()
                result = Path(event.value.path()).read_text()
                assert "v1458869937" in result and "2026" in result and "$18.50" in result
                page.route("**/priceatlas/snapshot.json", lambda route: route.fulfill(path=ROOT / "web/backup.json"))
                page.set_viewport_size({"width": 390, "height": 844})
                page.goto(url+"?month=2026-10")
                page.wait_for_selector("#app")
                assert "Price Atlas" in page.locator("#edition").inner_text()
                assert page.locator("#checkout").bounding_box()["y"] < 844
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.locator("#plus").click()
                assert page.locator("#checkout").inner_text() == "$22.68"
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                page.locator("fieldset").last.get_by_label("In pantry").fill("150")
                assert page.locator("#checkout").inner_text() == "$18.50"
                for recipe in ["pasta", "breakfast", "potato"]:
                    page.locator("#meal").select_option(recipe)
                    assert not page.locator("#warning").is_visible(), recipe
                page.locator("#meal").select_option("custom")
                page.locator("#add").click()
                first.get_by_label("Name").fill('<img src=x onerror="alert(1)">')
                first.get_by_label("Pack ($)").fill("3.65")
                assert page.locator("#lines img").count() == 0
                assert page.locator("#checkout").inner_text() == "$3.65"
                page.locator("#product").select_option("v1353834294")
                page.locator("#add").click()
                assert "Loose" in page.locator("fieldset").last.inner_text()
                page.locator("fieldset").last.get_by_role("button").click()
                assert page.locator("fieldset").count() == 1
                for width in (320,360,768,820,1024):
                    page.set_viewport_size({"width":width,"height":960})
                    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), width
                assert not errors, errors
                browser.close()
            print("Browser checks passed")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
