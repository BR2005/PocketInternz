"""Runs only inside the disposable, networkless browser image."""
import base64
import json
import sys
from playwright.sync_api import sync_playwright

def emit(**event):
    print(json.dumps(event), flush=True)

def relay(route):
    req = route.request
    if req.method != "GET" or req.resource_type not in ("document", "script", "stylesheet", "image", "font", "fetch", "xhr"):
        return route.abort()
    emit(fetch=req.url)
    response = json.loads(sys.stdin.readline())
    if not response:
        return route.abort()
    route.fulfill(status=response["status"], headers=response["headers"],
                  body=base64.b64decode(response["body"]))

def checks(page, strategy):
    # Only explicit demo controls are activated. Forms are never submitted.
    def el(key):
        return page.locator('[data-pi="' + key + '"]').first
    def visible(selector):
        return page.locator(selector).first.is_visible()
    def text(key):
        return el(key).inner_text()
    def click(key):
        el(key).click(timeout=1100)
        page.wait_for_timeout(180)
    result = {}
    if strategy == "landing":
        result.update({"Hero section":visible("main h1,header h1,[data-pi=hero]"),
                       "Feature cards":page.locator("[data-pi=feature],.feature,article").count() >= 2,
                       "Footer":visible("footer"),
                       "Contact form":page.evaluate("""() => [...document.forms].some(f =>
                         f.querySelector('input[type=email]') && f.querySelector('[required]') && !f.checkValidity())"""),
                       "Responsive navigation":page.evaluate("""() => !!document.querySelector('nav a[href]') &&
                         [...document.querySelectorAll('nav a[href^="#"]')].every(a=>!!document.getElementById(a.hash.slice(1)))""")})
    elif strategy == "tasks":
        # Safe demo interactions affect only local browser state.
        try:
            label = "Pocket sample task"
            el("new").fill(label)
            click("create")
            result["Create tasks"] = label in text("list")
            click("edit")
            el("edit-input").fill(label+" edited")
            click("save")
            result["Edit tasks"] = label+" edited" in text("list")
            page.reload(wait_until="domcontentloaded",timeout=7000)
            result["Persistent storage"] = label+" edited" in text("list")
            click("complete")
            result["Mark tasks as completed"] = visible('[data-pi=complete]:checked,[data-completed=true],[aria-checked=true]')
            click("active")
            result["Filter tasks"] = label not in text("list")
            click("all")
            click("delete")
            result["Delete tasks"] = label not in text("list")
        except Exception:
            result["Task interactions verified"] = False
    elif strategy == "shop":
        try:
            result["Product listing"] = visible("[data-pi=product]")
            before = text("products")
            el("search").fill("pocket-no-such-product-827")
            page.wait_for_timeout(400)
            result["Product search"] = before != text("products") and not visible("[data-pi=product]")
            el("search").fill("")
            page.wait_for_timeout(400)
            click("category")
            result["Category filtering"] = before != text("products")
            click("details")
            result["Product details"] = el("detail").is_visible()
            click("add")
            result["Shopping cart"] = el("cart").is_visible()
            first = float(el("total").get_attribute("data-value"))
            click("increase")
            result["Quantity management"] = "2" in text("quantity")
            result["Cart total calculation"] = first > 0 and abs(float(el("total").get_attribute("data-value")) - 2*first) < .01
        except Exception:
            result["Cart interactions verified"] = False
    return result

def run():
    task = json.loads(sys.stdin.readline())
    errors = []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(chromium_sandbox=True)
        context = browser.new_context(service_workers="block", accept_downloads=False)
        context.route("**/*", relay)
        page = context.new_page()
        page.set_default_timeout(1500)
        page.on("pageerror", lambda err: errors.append(str(err)[:240]))
        page.on("dialog", lambda d: d.dismiss())
        page.set_viewport_size({"width":1440,"height":900})
        response = page.goto(task["url"], wait_until="domcontentloaded", timeout=16000)
        if not response or not response.ok:
            raise ValueError("Deployment unavailable")
        emit(stage=2)
        shots = {}
        responsive = True
        for name,w,h in [("desktop",1440,900),("tablet",768,1024),("mobile",390,844)]:
            page.set_viewport_size({"width":w,"height":h})
            page.wait_for_timeout(480)
            responsive &= page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
            shots[name] = base64.b64encode(page.screenshot(type="jpeg",quality=82,timeout=3500)).decode()
        emit(stage=3)
        page.set_viewport_size({"width":1440,"height":900})
        result = checks(page,task["strategy"])
        result["Live deployment"] = True
        result["Mobile compatibility" if task["strategy"]=="landing" else "Responsive interface"] = responsive
        emit(captures=shots, checks=result, errors=errors[:6], http=response.status)
        browser.close()

if __name__ == "__main__":
    run()
