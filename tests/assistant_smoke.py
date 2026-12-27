"""Run from the repository with Python, Playwright, Chromium, FFmpeg and JDK 17+."""
import base64
import json
import os
import subprocess
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.client import HTTPConnection
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def check(page, video, java):
    def tap(selector):
        page.locator(selector).first.tap()

    def deliver(kind, data, request_id=""):
        page.evaluate("msg => channel.postMessage(JSON.stringify(msg))",
                      dict(type=kind, id=request_id, data=data))

    def receive(kind):
        page.wait_for_function("t => packets.some(a => a.type === t)", arg=kind)
        return page.evaluate("t => packets.splice(packets.findIndex(a => a.type === t),1)[0]", kind)

    tap("#mNavCenterFab")
    tap("#createProject")
    tap("#mfOpen")
    page.locator("#mfFiles").set_input_files(video)
    page.wait_for_function("model.layers[0].video?.readyState >= 2")
    expect(page.locator("#mfRun")).to_be_visible()
    assert page.evaluate("model.layers.length") == 3
    page.locator("#mfPrompt").fill("ตัดช่วงเงียบ")
    tap("#mfRun")
    expect(page.locator("#mfApply")).to_be_visible()
    assert page.evaluate("model.layers.length") == 3
    tap("#mfApply")
    page.wait_for_function("model.layers.length === 4")
    assert page.evaluate("""() => {
      const [right, left] = model.layers;
      return left.sourceOut > 2 && left.sourceOut < 2.3 && right.sourceIn > 3.7 &&
        right.sourceIn < 4.1 && Math.abs(left.duration - right.start) < 0.02 &&
        right.assetId === left.assetId;
    }""")
    tap("#mfRevert")
    page.wait_for_function("model.layers.length === 3")
    page.evaluate("""() => {
      const pair = new MessageChannel();
      window.channel = pair.port1;
      window.packets = [];
      channel.onmessage = e => packets.push(JSON.parse(e.data));
      window.postMessage('motionflow-assistant', location.origin, [pair.port2]);
    }""")
    tap("#mfOpen")
    tap('[data-mf="cloud"]')
    tap("#mfConfig")
    receive("configure")
    deliver("provider", "Mock")
    page.locator("#mfPrompt").fill("ลดเสียงเหลือครึ่งหนึ่ง")
    tap("#mfRun")
    cloud = receive("cloud")
    assert video.name not in json.dumps(cloud) and "data:" not in json.dumps(cloud)
    deliver("plan", json.dumps({"edits": [{"op": "volume", "percent": 50}]}), cloud["id"])
    expect(page.locator("#mfApply")).to_be_visible()
    assert page.evaluate("model.layers[0].volume") == 1
    tap("#mfApply")
    assert page.evaluate("model.layers[0].volume") == .5
    tap("#mfOpen")
    tap('[data-mf="mcp"]')
    tap("#mfConnect")
    receive("pair")
    token = java.stdout.readline().decode().strip()
    assert len(token) == 32
    deliver("paired", "http://127.0.0.1:39712/mcp")

    def post(body, key=token, origin=None):
        conn = HTTPConnection("127.0.0.1", 39712, timeout=20)
        headers = {"Content-Type": "application/json", "Authorization": "Bearer " + key,
                   "MCP-Protocol-Version": "2025-11-25", "Accept": "application/json, text/event-stream"}
        if origin:
            headers["Origin"] = origin
        try:
            conn.request("POST", "/mcp", body, headers)
            result = conn.getresponse()
            return result.status, result.read()
        finally:
            conn.close()

    assert post("{}", "wrong")[0] == 401
    assert post("{}", origin="https://other.invalid")[0] == 403

    def rpc(method, params=None, action=None, notification=False):
        request = dict(jsonrpc="2.0", method=method, params=params or {})
        if not notification:
            request["id"] = 1
        with ThreadPoolExecutor(1) as pool:
            result = pool.submit(post, json.dumps(request))
            body = base64.b64decode(java.stdout.readline()).decode()
            deliver("rpc", body, "test")
            if action:
                action()
            reply = receive("response")["data"]
            java.stdin.write(base64.b64encode(reply.encode()) + b"\n")
            java.stdin.flush()
            status, response = result.result()
            assert status == (202 if notification else 200)
            return json.loads(response)["result"] if response else {}

    def edit(ops, action=None):
        return rpc("tools/call", dict(name="edit_timeline", arguments=dict(edits=ops)), action)

    rpc("initialize", dict(protocolVersion="2025-11-25", capabilities={}, clientInfo=dict(name="test", version="1")))
    rpc("notifications/initialized", notification=True)
    assert len(rpc("tools/list")["tools"]) == 2
    assert video.name not in json.dumps(rpc("tools/call", dict(name="get_timeline")))
    assert edit([dict(op="unsupported")])["isError"]
    assert edit([dict(op="volume", percent=15), dict(op="split", at=100)])["isError"]
    assert edit([dict(op="volume", percent=20)], lambda: tap("#mfCancel"))["isError"]
    assert page.evaluate("model.layers[0].volume") == .5

    def interfere():
        expect(page.locator("#mfApply")).to_be_visible()
        page.evaluate("model.layers[0].volume = .2")
        tap("#mfApply")

    assert edit([dict(op="volume", percent=30)], interfere)["isError"]
    assert page.evaluate("model.layers[0].volume") == .2
    combined = [{"op": "cut", "from": 1, "to": 2}, {"op": "volume", "percent": 70}]
    assert not edit(combined, lambda: tap("#mfApply"))["isError"]
    assert page.evaluate("model.layers[0].sourceIn === 2 && model.layers[0].volume === .7")
    tap("#mfRevert")
    assert page.evaluate("model.layers.length === 3 && model.layers[0].volume === .2")


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        work = Path(tmp)
        with ZipFile(ROOT / "dist/MotionFlow.apk") as apk:
            apk.extractall(work, [p for p in apk.namelist() if p.startswith("assets/")])
        video = work / "private-clip.webm"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                        "testsrc2=size=320x180:rate=24:duration=6", "-f", "lavfi", "-i",
                        "sine=frequency=320:duration=6", "-af", "volume=enable='between(t,2,4)':volume=0",
                        "-c:v", "libvpx", "-threads", "2", "-deadline", "realtime", "-c:a", "libopus", video], check=True)
        compiler = ["javac"]
        if "ECJ_JAR" in os.environ:
            compiler = ["java", "-jar", os.environ["ECJ_JAR"], "-proc:none", "-1.8"]
        subprocess.run(compiler + ["-d", work, ROOT / "android/src/McpServer.java", ROOT / "tests/McpHarness.java"], check=True)
        handler = partial(SimpleHTTPRequestHandler, directory=str(work / "assets"))
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            url = f"http://127.0.0.1:{server.server_port}/"
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE"),
                                         args=["--enable-unsafe-swiftshader"])
            java = subprocess.Popen(["java", "-cp", work, "io.github.shioend.motionflow.McpHarness"],
                                    stdin=subprocess.PIPE, stdout=subprocess.PIPE)
            try:
                page = browser.new_page(viewport={"width": 1024, "height": 768}, locale="th-TH",
                                        is_mobile=True, has_touch=True)
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(url) else r.abort())
                page.add_init_script("localStorage.setItem('oms_hide_experimental_notice','1')")
                page.goto(url, wait_until="domcontentloaded")
                check(page, video, java)
                assert not errors, errors
                print("APK editor, local cuts, mock cloud and MCP listener passed")
            finally:
                java.terminate()
                java.wait()
                browser.close()
                server.shutdown()


if __name__ == "__main__":
    main()
