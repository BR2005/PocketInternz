"""Browser unit checks use only repository-owned HTML, with all networking blocked."""
import sys
import pytest

@pytest.fixture(scope="module")
def page():
    api=pytest.importorskip("playwright.sync_api")
    with api.sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome" if sys.platform=="win32" else None)
        context=browser.new_context(service_workers="block")
        context.route("**/*",lambda route:route.abort())
        page=context.new_page()
        yield page
        browser.close()

def test_landing_elements_on_owned_markup(page):
    from browser import checks
    page.set_content("""<nav><a href="#main">Home</a></nav><main id="main"><h1>Demo</h1>
      <article>A</article><article>B</article></main>
      <form><input type="email" required></form><footer>Example</footer>""")
    assert all(checks(page,"landing").values())
    page.set_content("<main>Missing controls</main>")
    assert not any(checks(page,"landing").values())

def test_shop_interactions_on_owned_markup(page):
    from browser import checks
    page.set_content("""<input data-pi="search" oninput="items.hidden=!!this.value">
    <button data-pi="category" onclick="second.hidden=true">Books</button>
    <section data-pi="products"><div id="items"><div data-pi="product">Book</div>
    <div id="second">Pen</div></div></section>
    <button data-pi="details" onclick="detail.hidden=false">Details</button>
    <div id="detail" data-pi="detail" hidden>Paperback</div>
    <button data-pi="add" onclick="cart.hidden=false">Add</button>
    <div data-pi="cart" id="cart" hidden>
    <span data-pi="quantity" id="quantity">1</span>
    <span data-pi="total" id="total" data-value="5">5</span>
    <button data-pi="increase" onclick="quantity.innerText='2';total.dataset.value='10'">Increase</button></div>""")
    result=checks(page,"shop")
    assert len(result)==7 and all(result.values()), result
