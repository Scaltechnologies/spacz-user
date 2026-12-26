"""Tiny client for the LOCAL SPACZ gateway (never production). Standard library only."""
import json, os, random, time, urllib.request, urllib.error, uuid

BASE = os.environ.get("SPACZ_BASE", "http://localhost:8080")
assert BASE.startswith("http://localhost:")

class ApiError(Exception):
    def __init__(self, status, body):
        super().__init__(f"{status} {body.get('error') if isinstance(body, dict) else body}: {body.get('message') if isinstance(body, dict) else ''}")
        self.status, self.body = status, body
        self.code = body.get("error") if isinstance(body, dict) else None

def call(method, path, body=None, token=None, headers=None, raw=False):
    h = {"Accept": "application/json"}
    data = None
    if body is not None:
        data = json.dumps(body).encode(); h["Content-Type"] = "application/json"
    if token: h["Authorization"] = "Bearer " + token
    h.update(headers or {})
    req = urllib.request.Request(BASE + path, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode()
            return (r.status, json.loads(txt) if txt else None) if raw else (json.loads(txt) if txt else None)
    except urllib.error.HTTPError as e:
        txt = e.read().decode()
        try: b = json.loads(txt)
        except Exception: b = txt
        raise ApiError(e.code, b)

def phone():
    return "9" + "".join(random.choice("0123456789") for _ in range(9))

def otp_login(ph, first="Test", role="USER", last=None):
    r = call("POST", "/api/auth/otp/request", {"phone": ph})
    code = r.get("devCode") or r.get("code")
    assert code, "OTP_EXPOSE_CODE must be true locally"
    try:
        return call("POST", "/api/auth/otp/verify", {"phone": ph, "code": code})
    except ApiError as e:
        if e.code != "REGISTRATION_REQUIRED": raise
        body = {"phone": ph, "code": code, "role": role, "firstName": first}
        if last: body["lastName"] = last
        return call("POST", "/api/auth/otp/verify", body)

def new_student(first="Student"):
    ph = phone(); a = otp_login(ph, first)
    return ph, a["accessToken"], a

def ikey(): return str(uuid.uuid4())
