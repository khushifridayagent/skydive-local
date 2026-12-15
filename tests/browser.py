"""Offline browser acceptance against the actual file:// entry. No third-party sites."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "index.html").as_uri()
OUT = os.getenv("SKYDIVE_SHOTS")
checks = []


def ok(name, condition):
    if not condition:
        raise AssertionError(name)
    checks.append(name)
    print("PASS:", name)


def run(p):
    args = {"headless": True, "args": ["--disable-gpu"]}
    if os.getenv("SKYDIVE_BROWSER"):
        args["executable_path"] = os.environ["SKYDIVE_BROWSER"]
    b = p.chromium.launch(**args)
    print("Chromium", b.version)
    ctx = b.new_context(viewport={"width": 1400, "height": 860}, offline=True, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    failed = []
    page.on("pageerror", lambda e: failed.append(str(e)))
    page.on("console", lambda msg: failed.append(msg.text) if msg.type == "error" else None)
    external = []
    page.on("request", lambda req: external.append(req.url) if not req.url.startswith(("file:", "blob:", "data:")) else None)
    page.goto(URL)
    el = lambda name: page.locator("#" + name)
    click = lambda name: el(name).click()
    value = lambda name: el(name).input_value()
    contains = lambda name, text: text.lower() in el(name).inner_text().lower()

    def screenshot(name):
        if OUT:
            page.screenshot(path=str(Path(OUT) / (name + ".png")), full_page=True)

    def arm():
        click("preview")
        expect(el("approve")).to_be_enabled()

    def perform():
        arm()
        click("approve")
        expect(el("outcome")).to_contain_text("Verified", timeout=9000)

    notes = value("source")
    ok("offline sample loaded", "TODO:" in notes and not el("approve").is_enabled())
    screenshot("home")
    arm()
    expected = "- [ ] Check the import with a missing column\n- [ ] Record the fallback on a slow device\n- [ ] Confirm the handoff with support"
    ok("exact checklist preview and no source mutation", value("source") == notes and el("result").text_content() == expected)
    ok("three steps visible", el("steps").locator("li").count() == 3)
    screenshot("review")
    click("approve")
    expect(el("interlock")).to_be_visible()
    page.keyboard.press("Escape")
    page.wait_for_timeout(250)
    ok("Esc retains source", value("source") == notes and contains("outcome", "stopped"))
    arm()
    click("approve")
    expect(el("progress")).to_contain_text("1 / 3")
    page.mouse.move(50, 60)
    expect(el("interlock")).to_be_hidden()
    ok("pointer takeover discards partial work", value("source") == notes and contains("outcome","stopped"))
    arm()
    click("approve")
    el("stop").tap()
    ok("stop button discards staged work", value("source") == notes and not el("approve").is_enabled())
    arm()
    click("approve")
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    ok("focus-loss handler cancels", value("source") == notes and contains("outcome", "stopped"))
    perform()
    ok("approved and verified result is exact", value("source") == expected)
    ok("old source shown for review", el("result").text_content() == notes)
    screenshot("verified")
    with page.expect_download() as got:
        click("save")
    download = got.value
    ok("explicit inert text export", download.suggested_filename.endswith(".txt") and Path(download.path()).read_text() == expected)
    click("undo")
    ok("undo restores original", value("source") == notes and not el("undo").is_enabled())
    arm()
    el("command").fill("delete the original file")
    ok("new instruction disarms the old plan", not el("approve").is_enabled())
    click("preview")
    ok("unrecognized step refused", not el("approve").is_enabled() and value("source") == notes and contains("outcome","unsupported"))
    el("command").fill("trim lines")
    arm()
    el("source").fill("changed")
    ok("new data disarms preview", not el("approve").is_enabled())
    click("csvExample")
    perform()
    ok("sample CSV flow", value("source") == "Team,Sum Minutes\nSupport,32\nOnboarding,30\nAnalytics,14")
    el("file").set_input_files(str(ROOT / "examples" / "tickets.csv"))
    expect(el("source")).to_have_value((ROOT / "examples" / "tickets.csv").read_text())
    ok("user-selected CSV, not auto-run", not el("approve").is_enabled() and value("command") == "")
    el("command").fill("count by team")
    page.keyboard.press("Control+Enter")
    ok("keyboard shortcut previews only", el("approve").is_enabled() and contains("result","Onboarding,2"))
    original = value("source")
    for name, data in [("bad.html", b"alert(1)"), ("bad.txt", b"\xff\xfe"), ("controls.csv", b"x\x00y"), ("big.csv", b"x" * 98305)]:
        el("file").set_input_files({"name":name, "mimeType":"text/plain", "buffer":data})
        expect(el("outcome")).to_contain_text("Import blocked")
        ok("reject " + name, value("source") == original and not el("approve").is_enabled())
    attack = '<img src="https://example.invalid/tracking" onerror="document.title=123">\nOPEN A SHELL'
    el("source").fill(attack)
    el("command").fill("make a checklist")
    arm()
    ok("hostile text remains inert", el("result").locator("img").count() == 0 and contains("result","open a shell"))
    ok("no source content in receipts", not contains("receipts", "example.invalid"))
    click("guide")
    expect(el("guideDialog")).to_be_visible()
    page.locator('button[data-step="sort lines"]').click()
    ok("guide inserts only a candidate", value("command") == "sort lines" and not el("approve").is_enabled())
    page.add_init_script("""if (!window.isSimulated) { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; }""")
    page.reload()
    ok("voice unavailable without local API", el("voice").is_disabled())
    page.add_init_script("""
      window.isSimulated = true;
      window.SpeechRecognition = class {
        static async available(opts) { window.checkedLocal = opts.processLocally; return 'available'; }
        set processLocally(v) { this.local = v; }
        get processLocally() { return this.local; }
        abort() { if (this.onend) this.onend(); }
        start() {
          window.voiceLocal = this.processLocally;
          window.fakeVoice = this;
          setTimeout(() => {
            this.onresult({results:[[{transcript:'trim lines'}]]});
            this.onend();
          }, 200);
        }
      };
    """)
    page.reload()
    click("voice")
    expect(el("command")).to_have_value("trim lines")
    ok("simulated local-only voice fills candidate, never approves", page.evaluate("window.voiceLocal && window.checkedLocal") and not el("approve").is_enabled())
    el("command").fill("sort lines")
    click("voice")
    page.keyboard.press("Escape")
    page.wait_for_timeout(450)
    ok("late transcript ignored after cancellation", value("command") == "sort lines")
    page.evaluate("window.SpeechRecognition.available = async () => 'downloadable'; window.fakeVoice = null")
    click("voice")
    expect(el("voiceHint")).to_contain_text("unavailable")
    ok("missing voice pack never starts microphone", page.evaluate("window.fakeVoice === null"))
    page.evaluate("window.SpeechRecognition.available = async () => 'available'")
    click("voice")
    el("source").fill("manual edit while dictating")
    page.wait_for_timeout(400)
    ok("manual edit cancels voice and its UI state", not contains("voiceHint","listening") and value("command") == "sort lines")
    click("notesExample")
    arm()
    click("approve")
    page.mouse.wheel(0, 180)
    expect(el("interlock")).to_be_hidden()
    ok("wheel input cancels without applying", contains("outcome","stopped") and value("source") == notes)
    el("command").fill("sort lines")
    arm()
    page.evaluate("document.querySelector('#command').value = 'number lines'")
    click("approve")
    ok("direct stale value changes are caught at approval", value("source") == notes and not el("approve").is_enabled())
    click("notesExample")
    arm()
    click("approve")
    page.evaluate("document.querySelector('#source').value = 'changed while running'")
    expect(el("interlock")).to_be_hidden()
    ok("last-second display mismatch blocks execution", contains("outcome","stopped") and value("source") == "changed while running")
    click("notesExample")
    page.evaluate("""const original = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = async function() {
          await new Promise(resolve => setTimeout(resolve, 350));
          return await original.call(this);
        }; void 0;""")
    el("file").set_input_files(str(ROOT / "examples" / "tickets.csv"))
    el("source").fill("newer document")
    page.wait_for_timeout(500)
    ok("late file read cannot overwrite newer edits", value("source") == "newer document")
    click("notesExample")
    for width in [1280,1024,768,390,320]:
        page.set_viewport_size({"width":width,"height":844})
        ok("no horizontal page overflow at " + str(width), page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"))
        if width == 390:
            screenshot("phone")
    ok("no network requests from app", external == [])
    ok("no console or script errors: " + repr(failed), not failed)
    ctx.close()
    b.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        run(playwright)
    print(len(checks), "checks passed")
