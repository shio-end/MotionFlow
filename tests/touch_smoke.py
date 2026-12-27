"""Run with Python 3, Playwright and Chromium installed: python tests/touch_smoke.py."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def check_controls(page):
    def tap(selector):
        page.locator(selector).first.tap()

    def back():
        assert page.evaluate("omsAppBackRouter.handleInternalBack()")

    def check_toolbar():
        page.wait_for_function("""() => {
          const toolbar = document.querySelector('.timelineArea > .transport');
          const pane = toolbar.getBoundingClientRect();
          const buttons = [...toolbar.querySelectorAll('button')].filter(b => b.offsetWidth);
          const rects = buttons.map(b => b.getBoundingClientRect()).sort((a, b) => a.left - b.left);
          return buttons.length === 10 && rects.every((r, i) =>
            r.height >= 40 && r.left >= pane.left - 1 && r.right <= pane.right + 1 &&
            (!i || rects[i-1].right <= r.left + 0.5)) && buttons.every(b => {
              const r = b.getBoundingClientRect();
              return b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
            });
        }""")

    tap("#omsHomeAbout")
    expect(page.locator("#omsCreditsTitle")).to_contain_text("MotionFlow")
    assert page.evaluate("""() => {
        const links = [...document.querySelectorAll('.mfAboutLinks a')];
        return links.length === 6 && links.every(a =>
          a.href === motionFlowInfo.repo || a.href.startsWith(motionFlowInfo.repo + '/')) &&
          links.some(a => a.href.endsWith('/dist/MotionFlow.apk'));
    }""")
    tap(".mfAboutNav button:last-child")
    page.locator("#omsCreditsSearch").fill("Open Motion")
    expect(page.locator("[data-credit-id=openmotion] h4")).to_have_text("Open Motion")
    back()
    expect(page.locator("#omsCreditsDialog")).to_be_hidden()
    tap(".mNavTab[data-tab=tutorial]")
    tap("[data-tut=ai]")
    expect(page.locator("#mfGuide")).to_contain_text("ตัดออก 1-3")
    back()
    expect(page.locator("#mfGuide")).to_be_hidden()
    tap(".mNavTab[data-tab=beranda]")
    tap("#homeAMLink")
    expect(page.locator(".amImportDialog")).to_be_visible()
    back()
    expect(page.locator(".amImportDialog")).to_be_hidden()
    tap("#mNavCenterFab")
    tap("#createProject")
    editor = page.locator("#editor")
    expect(editor).to_be_visible()
    check_toolbar()
    tap("#jumpEnd")
    page.wait_for_function("model.time > 0")
    tap("#jumpStart")
    page.wait_for_function("model.time === 0")
    tap("#viewmodeBtn")
    expect(page.locator("#viewmodeMenu")).to_be_visible()
    back()
    expect(page.locator("#viewmodeMenu")).to_be_hidden()
    expect(editor).to_be_visible()
    tap("#plusBtn")
    tap("[data-add=rect]")
    tap('.omsInsCard[data-ins="move"]')
    project_id = page.evaluate("model.project.id")
    for width, height in [(1024, 768), (360, 780), (820, 390), (768, 1024), (1280, 800)]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("() => innerWidth === " + str(width))
        check_toolbar()
        expect(page.locator("#transformBackSide")).to_be_visible()
        assert page.evaluate("model.project.id") == project_id
        assert page.evaluate("ui.drawerMode") == "move"
    back()
    page.wait_for_function("ui.drawerMode === 'root'")
    back()
    expect(page.locator("#drawer")).to_be_hidden()
    tap("#undoBtn")
    page.wait_for_function("model.layers.length === 2")
    tap("#redoBtn")
    page.wait_for_function("model.layers.length === 3")
    tap("#backHome")
    recent = page.locator("#mRecentProjectsGrid .projectCard").first
    expect(recent).to_be_visible()
    recent.scroll_into_view_if_needed()
    box = recent.bounding_box()
    session = page.context.new_cdp_session(page)
    session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [
        {"x": box["x"] + box["width"]/2, "y": box["y"] + box["height"]/2}
    ]})
    # A thumbnail may finish loading while a finger is on the card.
    assert recent.evaluate("""card => {
        window.omsRefreshRecentProjects();
        return card.isConnected && card === document.querySelector('#mRecentProjectsGrid .projectCard');
    }""")
    expect(page.locator("#projectSelectionBar")).to_be_visible()
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    expect(page.locator("#projectActionDuplicate")).to_be_enabled()
    assert page.evaluate("ui.projectSelectionActive()")
    back()
    recent.tap()
    expect(editor).to_be_visible()
    assert page.evaluate("model.project.id") == project_id
    assert page.evaluate("model.layers.length") == 3


def main():
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE"),
                                             args=["--enable-unsafe-swiftshader"])
        try:
            page = browser.new_page(viewport={"width": 800, "height": 1280}, locale="th-TH",
                                    is_mobile=True, has_touch=True, service_workers="block")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("""
                localStorage.setItem('oms_hide_experimental_notice', '1');
                sessionStorage.setItem('oms_pwa_notif_dismissed', '1');
            """)
            page.goto(url, wait_until="domcontentloaded")
            check_controls(page)
            assert not errors, errors
            print("Touch checks passed")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
