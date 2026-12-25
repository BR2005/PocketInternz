import base64
import io
import pytest
from PIL import Image
import main
from broker import public_ip,target

@pytest.mark.parametrize("host",["127.0.0.1","::1","10.0.0.1","169.254.169.254","168.63.129.16","::ffff:127.0.0.1"])
def test_non_public(host):
    with pytest.raises(ValueError):
        public_ip(host)

def test_bad_url():
    with pytest.raises(ValueError):
        target("file:///invalid")

@pytest.fixture(autouse=True)
def configure(monkeypatch):
    monkeypatch.setenv("AI_EVALUATION_ENABLED","true")
    monkeypatch.setenv("ISOLATED_BROWSER_ENABLED","true")
    monkeypatch.delenv("GEMINI_API_KEY",raising=False)

def request(blank=False):
    im=Image.new("RGB",(200,200))
    if not blank:
        im.paste("white",(0,0,120,120))
    b=io.BytesIO()
    im.save(b,format="PNG")
    return main.Request(mode="AUTOMATED",consent=True,policy=dict(title="Test",description="Test",strategy="landing",code="WD",requirements=[],rubric={"requirements":100}),
                        description="test",url="https://example.org",repo="",dataset="",files=[dict(kind="terminal",data=base64.b64encode(b.getvalue()).decode())])

def test_unreadable():
    assert "review" in list(main.events(request(True)))[-1]

def test_unavailable(monkeypatch):
    def unavailable(*args):
        raise ValueError()
    monkeypatch.setattr(main,"capture",unavailable)
    assert "review" in list(main.events(request()))[-1]

def test_ai_failure(monkeypatch):
    req=request()
    req.policy.code="DS"
    monkeypatch.delenv("GEMINI_API_KEY",raising=False)
    assert "retry" in list(main.events(req))[-1]

def test_authenticated_multimodal_stream(monkeypatch):
    import json
    import secrets
    import asyncio

    req = request()
    req.policy.requirements = [{"label": "Footer", "mandatory": True}]
    req.files.append(main.File(kind="output", data=req.files[0].data))
    key = secrets.token_hex(32)
    monkeypatch.setenv("EVALUATOR_SECRET", key)
    monkeypatch.setenv("GEMINI_MODEL", "fixture")
    monkeypatch.setenv("GEMINI_API_KEY", secrets.token_hex(32))

    def capture(*args):
        yield {"stage": 2}
        yield {"stage": 3}
        yield {"captures": {k: req.files[0].data for k in ("desktop","tablet","mobile")},
               "http": 200, "errors": [], "checks": {"Footer": True}}

    def provider(url, **options):
        parts = options["json"]["contents"][0]["parts"]
        assert sum("inlineData" in part for part in parts) == 5
        assert "Footer" in parts[-2]["text"]
        finding = dict(marks=[80],confidence=0.88,manualReviewRequired=False,
                       completedRequirements=["Footer"],strengths=["Clear layout"],
                       improvements=["Check spacing"],terminal="One warning")
        return main.httpx.Response(200, request=main.httpx.Request("POST", url),
            json={"candidates":[{"content":{"parts":[{"text":json.dumps(finding)}]}}],
                  "usageMetadata":{"totalTokenCount":234}})

    monkeypatch.setattr(main, "capture", capture)
    monkeypatch.setattr(main.httpx, "post", provider)
    async def exercise():
        transport = main.httpx.ASGITransport(app=main.app)
        async with main.httpx.AsyncClient(transport=transport, base_url="http://fixture.test") as client:
            denied = await client.post("/evaluate", json=req.model_dump())
            assert denied.status_code == 403
            result = await client.post("/evaluate", json=req.model_dump(), headers={"Authorization":"Bearer "+key})
            events = [json.loads(line) for line in result.iter_lines()]
            assert [e["stage"] for e in events if "stage" in e] == list(range(7))
            assert events[-1]["finding"]["breakdown"] == {"requirements":80}
            assert events[-1]["usage"]["tokens"] == 234
    asyncio.run(exercise())

def test_assisted_and_no_permission(monkeypatch):
    req=request()
    req.consent=False
    monkeypatch.setattr(main,"capture",lambda *a:pytest.fail("Unexpected browser"))
    calls=[]
    monkeypatch.setattr(main,"gemini",lambda *a:calls.append(1) or {"finding":{}})
    assert "review" in list(main.events(req))[-1]
    req.consent=True
    monkeypatch.setenv("ISOLATED_BROWSER_ENABLED","false")
    assert "review" in list(main.events(req))[-1]
    req.mode="AI_ASSISTED"
    assert "finding" in list(main.events(req))[-1]
    assert calls==[1]
