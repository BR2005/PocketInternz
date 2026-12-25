"""Trusted host side. The disposable browser can request only same-origin public GETs."""
import base64
import http.client
import ipaddress
import json
import socket
import ssl
import subprocess
import threading
import uuid
from pathlib import Path
from urllib.parse import urlsplit, urljoin

def target(url):
    parsed = urlsplit(url)
    if (len(url)>2048 or parsed.scheme not in ("https","http") or not parsed.hostname or
        parsed.username is not None or parsed.password is not None or "\\" in url or
        parsed.port not in (None,443 if parsed.scheme=="https" else 80)):
        raise ValueError("Unsafe URL")
    return parsed

def public_ip(host):
    addresses = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    for entry in addresses:
        ip = ipaddress.ip_address(entry[4][0])
        if (not ip.is_global or ip.is_multicast or ip.is_reserved or
            (ip.version == 6 and (ip.ipv4_mapped or ip.sixtofour or ip.teredo or
             ip in ipaddress.ip_network('64:ff9b::/96'))) or str(ip)=="168.63.129.16"):
            raise ValueError("Non-public destination")
    return addresses[0][4][0]

def fetch(origin, url, budget, redirects=0):
    p = target(url)
    if p.netloc.lower()!=origin.netloc.lower() or p.scheme!=origin.scheme or redirects>4:
        return None
    budget[0] -= 1
    if budget[0]<0 or budget[1]<=0:
        raise ValueError("Resource limit")
    address = public_ip(p.hostname)
    conn = http.client.HTTPConnection(p.hostname,timeout=4)
    sock = socket.create_connection((address,443 if p.scheme=="https" else 80),timeout=4)
    try:
        conn.sock = ssl.create_default_context().wrap_socket(sock,server_hostname=p.hostname) if p.scheme=="https" else sock
        path = (p.path or "/") + ("?"+p.query if p.query else "")
        conn.request("GET",path,headers={"Host":p.netloc,"User-Agent":"PocketInternz-DemoReview/1.0","Accept-Encoding":"identity"})
        r = conn.getresponse()
        if r.status in (301,302,303,307,308):
            return fetch(origin,urljoin(url,r.getheader("Location","")),budget,redirects+1)
        data = r.read(3_000_001)
        budget[1] -= len(data)
        if len(data)>3_000_000 or budget[1]<0:
            return None
        return {"status":r.status,"headers":{"content-type":r.getheader("Content-Type","text/plain")},
                "body":base64.b64encode(data).decode()}
    finally:
        conn.close()
        sock.close()

def capture(url,strategy):
    origin=target(url)
    public_ip(origin.hostname)
    name="pi-"+uuid.uuid4().hex
    cmd=["docker","run","--rm","--name",name,"--init","--network","none","--read-only",
         "--user","pwuser","--cpus","1","--memory","768m","--pids-limit","180",
         "--tmpfs","/tmp:rw,nosuid,nodev,size=200m","--shm-size","128m","--cap-drop","ALL",
         "--security-opt","no-new-privileges",
         "--security-opt","seccomp="+str(Path(__file__).resolve().with_name("seccomp_profile.json")),
         "-i","pocket-browser:1"]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    def stop():
        proc.kill()
        subprocess.run(["docker","rm","-f",name],capture_output=True,timeout=8)
    timer=threading.Timer(55,stop)
    timer.start()
    budget=[100,16_000_000]
    try:
        print(json.dumps({"url":url,"strategy":strategy}),file=proc.stdin,flush=True)
        for _ in range(110):
            line=proc.stdout.readline(6_000_000)
            if not line:
                break
            evt=json.loads(line)
            if "fetch" in evt:
                try:
                    reply=fetch(origin,evt["fetch"],budget)
                except (ValueError,OSError,http.client.HTTPException):
                    reply=None
                print(json.dumps(reply),file=proc.stdin,flush=True)
            elif evt.get("stage") in (2,3):
                yield {"stage":evt["stage"]}
            elif set(evt.get("captures",{}))=={"desktop","mobile","tablet"}:
                yield {k:evt[k] for k in ("captures","checks","errors","http")}
                return
        raise ValueError("Browser unavailable")
    finally:
        timer.cancel()
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            stop()
