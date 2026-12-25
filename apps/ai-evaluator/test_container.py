"""Exercise Chromium and the broker without DNS, external requests or submitted code."""
import base64
import io
import os

import pytest
from PIL import Image

import broker


@pytest.mark.skipif(os.getenv("TEST_BROWSER_CONTAINER") != "1", reason="requires pocket-browser:1")
def test_networkless_container(monkeypatch):
    html = b"""<nav><a href="#start">Start</a></nav>
    <main id="start"><h1>Example</h1><article>A</article><article>B</article></main>
    <form><input type="email" required></form><footer>Example</footer>"""
    monkeypatch.setattr(broker, "public_ip", lambda host: "fixture")
    monkeypatch.setattr(broker, "fetch", lambda *_: {
        "status": 200, "headers": {"content-type": "text/html"},
        "body": base64.b64encode(html).decode(),
    })
    events = list(broker.capture("https://fixture.test/", "landing"))
    assert events[:2] == [{"stage": 2}, {"stage": 3}]
    assert all(events[-1]["checks"].values())
    for name, size in {"mobile": (390, 844), "tablet": (768, 1024), "desktop": (1440, 900)}.items():
        with Image.open(io.BytesIO(base64.b64decode(events[-1]["captures"][name]))) as shot:
            assert shot.size == size
