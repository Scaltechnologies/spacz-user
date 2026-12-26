"""Payment lifecycle against the LOCAL stack + local Razorpay mock. Prints PASS/FAIL per check."""
import datetime, hashlib, hmac, json, os, subprocess, threading, time, urllib.request
import spacz
from spacz import call, ApiError

SECRET = "local-mock-key-secret-not-real"
WEBHOOK_SECRET = "local-mock-webhook-secret-not-real"
MOCK = os.environ.get("RAZORPAY_MOCK", "http://localhost:9010")
HALL = int(os.environ.get("SPACZ_HALL", 7))
results = []

def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)

def mock(path, body=None):
    req = urllib.request.Request(MOCK + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"}, method="POST" if body is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())

def sig(order_id, pay_id):
    return hmac.new(SECRET.encode(), f"{order_id}|{pay_id}".encode(), hashlib.sha256).hexdigest()

def free_seats(start, end):
    lay = call("GET", f"/api/studyhalls/{HALL}/layout?startDate={start}&endDate={end}")
    return [c for f in lay["floors"] for b in f["blocks"] for c in b["layout"]["cells"]
            if c["type"] == "SEAT" and c["status"] == "AVAILABLE" and c["available"]]

def seat_state(seat_id, start, end):
    lay = call("GET", f"/api/studyhalls/{HALL}/layout?startDate={start}&endDate={end}")
    for f in lay["floors"]:
        for b in f["blocks"]:
            for c in b["layout"]["cells"]:
                if c.get("seatId") == seat_id: return c["status"], c["available"]

def dates(offset, days=2):
    s = datetime.date.today() + datetime.timedelta(days=offset)
    return s.isoformat(), (s + datetime.timedelta(days=days - 1)).isoformat()

def book(tok, seat_id, start, end):
    return call("POST", "/api/bookings", {"studyHallId": HALL, "seatId": seat_id, "plan": "DAILY", "startDate": start, "endDate": end}, token=tok)

def pay(tok, booking_id, method="ONLINE", key=None):
    return call("POST", "/api/payments", {"bookingId": booking_id, "paymentMethod": method}, token=tok,
                headers={"Idempotency-Key": key or spacz.ikey()})

# wait for studyhall to come back after the container was recreated
for _ in range(60):
    try:
        call("GET", f"/api/studyhalls/{HALL}"); break
    except Exception: time.sleep(3)

start, end = dates(5)

# ── 1. quote == booking total; order creation; public key only ─────────────────────────────────────
ph, tok, _ = spacz.new_student("Online")
seat = free_seats(start, end)[0]["seatId"]
q = call("POST", "/api/bookings/quote", {"studyHallId": HALL, "seatId": seat, "plan": "DAILY", "startDate": start, "endDate": end}, token=tok)
b = book(tok, seat, start, end)
check("quote total equals booking total", float(q["totalPrice"]) == float(b["totalPrice"]), f"{q['totalPrice']} vs {b['totalPrice']}")
check("booking starts PENDING with a hold", b["status"] == "PENDING" and b["holdExpiresAt"])
key = spacz.ikey()
p = pay(tok, b["id"], key=key)
check("ONLINE payment creates a Razorpay order", p["gatewayOrderId"] and p["gatewayOrderId"].startswith("order_"), p["status"])
check("only the PUBLIC key id is returned", p["gatewayKeyId"] == "rzp_test_localmock" and "secret" not in json.dumps(p).lower())
check("server amount = booking total", float(p["amount"]) == float(b["totalPrice"]))

# ── 2. idempotency / duplicate payment requests ────────────────────────────────────────────────────
p_same = pay(tok, b["id"], key=key)
check("same Idempotency-Key returns the same payment", p_same["paymentId"] == p["paymentId"])
p_other = pay(tok, b["id"])
check("a second create while one is open returns the open payment", p_other["paymentId"] == p["paymentId"])
out = []
ths = [threading.Thread(target=lambda: out.append(pay(tok, b["id"])["paymentId"])) for _ in range(4)]
[t.start() for t in ths]; [t.join() for t in ths]
check("4 concurrent creates -> still one payment", len(set(out)) == 1 and out[0] == p["paymentId"], str(set(out)))

# ── 3. invalid signature ──────────────────────────────────────────────────────────────────────────
captured = mock("/mock/pay", {"order_id": p["gatewayOrderId"], "status": "captured"})["payment_id"]
try:
    call("POST", f"/api/payments/{p['paymentId']}/verify", {"gatewayOrderId": p["gatewayOrderId"], "gatewayPaymentId": captured, "gatewaySignature": "0" * 64}, token=tok)
    check("invalid signature rejected", False)
except ApiError as e:
    check("invalid signature rejected", e.status == 401 and e.code == "PAYMENT_SIGNATURE_INVALID", f"{e.status} {e.code}")
check("booking not confirmed by a bad signature", call("GET", f"/api/bookings/{b['id']}", token=tok)["status"] == "PENDING")

# ── 4. successful payment, then duplicate callback ────────────────────────────────────────────────
v = call("POST", f"/api/payments/{p['paymentId']}/verify", {"gatewayOrderId": p["gatewayOrderId"], "gatewayPaymentId": captured, "gatewaySignature": sig(p["gatewayOrderId"], captured)}, token=tok)
bk = call("GET", f"/api/bookings/{b['id']}", token=tok)
check("verified payment -> SUCCESS", v["status"] == "SUCCESS", v["status"])
check("booking CONFIRMED only after server verification", bk["status"] == "CONFIRMED")
v2 = call("POST", f"/api/payments/{p['paymentId']}/verify", {"gatewayOrderId": p["gatewayOrderId"], "gatewayPaymentId": captured, "gatewaySignature": sig(p["gatewayOrderId"], captured)}, token=tok)
tx = call("GET", f"/api/payments/transactions?bookingId={b['id']}", token=tok)["content"]
check("duplicate verify is harmless (one ledger entry)", v2["status"] == "SUCCESS" and len([t for t in tx if t["type"] == "PAYMENT"]) == 1, f"{len(tx)} tx")
try:
    pay(tok, b["id"]); check("paid booking cannot be paid again", False)
except ApiError as e:
    check("paid booking cannot be paid again", e.status == 409, f"{e.status} {e.code}")
hist = call("GET", f"/api/bookings/{b['id']}/history", token=tok)
check("booking history has status changes, payments, ledger", len(hist["statusHistory"]) >= 2 and len(hist["payments"]) >= 1 and len(hist["transactions"]) >= 1)
ph_list = call("GET", "/api/payments/history", token=tok)["content"]
check("payment history lists the payment", any(x["paymentId"] == p["paymentId"] for x in ph_list))

# ── 5. failed payment, then retry ─────────────────────────────────────────────────────────────────
s2, e2 = dates(8)
ph2, tok2, _ = spacz.new_student("Failer")
seat2 = free_seats(s2, e2)[0]["seatId"]
b2 = book(tok2, seat2, s2, e2)
p2 = pay(tok2, b2["id"])
failed = mock("/mock/pay", {"order_id": p2["gatewayOrderId"], "status": "failed"})["payment_id"]
r2 = call("POST", f"/api/payments/{p2['paymentId']}/verify", {"gatewayOrderId": p2["gatewayOrderId"], "gatewayPaymentId": failed, "gatewaySignature": sig(p2["gatewayOrderId"], failed)}, token=tok2)
check("failed gateway payment -> not SUCCESS", r2["status"] in ("FAILED", "PROCESSING", "PENDING"), r2["status"])
c2 = call("POST", f"/api/payments/{p2['paymentId']}/cancel", token=tok2)
check("cancelled checkout -> CANCELLED/FAILED, booking still PENDING", c2["status"] in ("CANCELLED", "FAILED") and call("GET", f"/api/bookings/{b2['id']}", token=tok2)["status"] == "PENDING", c2["status"])
rt = call("POST", f"/api/payments/{p2['paymentId']}/retry", token=tok2)
check("retry creates a new gateway order", rt["gatewayOrderId"] != p2["gatewayOrderId"] and rt["attemptNumber"] == 2, f"attempt {rt['attemptNumber']}")
ok2 = mock("/mock/pay", {"order_id": rt["gatewayOrderId"], "status": "captured"})["payment_id"]
rv = call("POST", f"/api/payments/{rt['paymentId']}/verify", {"gatewayOrderId": rt["gatewayOrderId"], "gatewayPaymentId": ok2, "gatewaySignature": sig(rt["gatewayOrderId"], ok2)}, token=tok2)
check("retry then success -> booking CONFIRMED", rv["status"] == "SUCCESS" and call("GET", f"/api/bookings/{b2['id']}", token=tok2)["status"] == "CONFIRMED")

# ── 6. webhook: bad signature, valid capture after the app was closed, duplicate delivery ──────────
s3, e3 = dates(11)
ph3, tok3, _ = spacz.new_student("Webhook")
seat3 = free_seats(s3, e3)[0]["seatId"]
b3 = book(tok3, seat3, s3, e3)
p3 = pay(tok3, b3["id"])
pid3 = mock("/mock/pay", {"order_id": p3["gatewayOrderId"], "status": "captured"})["payment_id"]
body = json.dumps({"id": "evt_" + pid3, "event": "payment.captured", "payload": {"payment": {"entity": {
    "id": pid3, "order_id": p3["gatewayOrderId"], "status": "captured", "amount": int(round(float(p3["amount"]) * 100)), "currency": "INR"}}}})
try:
    call("POST", "/api/payments/webhook", json.loads(body), headers={"X-Razorpay-Signature": "bad"}); check("webhook with bad signature rejected", False)
except ApiError as e:
    check("webhook with bad signature rejected", e.status in (400, 401), str(e.status))
good = hmac.new(WEBHOOK_SECRET.encode(), body.encode(), hashlib.sha256).hexdigest()
def raw_webhook(sig_):
    req = urllib.request.Request(spacz.BASE + "/api/payments/webhook", data=body.encode(), headers={"Content-Type": "application/json", "X-Razorpay-Signature": sig_}, method="POST")
    return urllib.request.urlopen(req).status
check("valid webhook accepted", raw_webhook(good) == 200)
check("webhook alone confirms the booking (app closed mid-payment)", call("GET", f"/api/bookings/{b3['id']}", token=tok3)["status"] == "CONFIRMED")
check("duplicate webhook delivery accepted and ignored", raw_webhook(good) == 200 and len([t for t in call("GET", f"/api/payments/transactions?bookingId={b3['id']}", token=tok3)["content"] if t["type"] == "PAYMENT"]) == 1)

# ── 7. Pay at Hall ────────────────────────────────────────────────────────────────────────────────
s4, e4 = dates(14)
ph4, tok4, _ = spacz.new_student("AtHall")
seat4 = free_seats(s4, e4)[0]["seatId"]
b4 = book(tok4, seat4, s4, e4)
p4 = pay(tok4, b4["id"], "PAY_AT_HALL")
check("Pay-at-Hall returns QR + 6-digit code once", p4.get("qrPayload") and p4.get("verificationCode") and len(p4["verificationCode"].replace(" ", "")) == 6)
g4 = call("GET", f"/api/payments/{p4['paymentId']}", token=tok4)
check("code is never returned again", "verificationCode" not in g4 and "qrPayload" not in g4)
check("Pay-at-Hall booking stays PENDING (not paid yet)", call("GET", f"/api/bookings/{b4['id']}", token=tok4)["status"] == "PENDING")
vendor_phone = os.environ.get("SPACZ_VENDOR_PHONE") or subprocess.run(["docker", "exec", "spacz-postgres-1", "psql", "-U", "postgres", "-d", "spacz_auth", "-tAc", "select phone from user_accounts where id=14"], capture_output=True, text=True).stdout.strip()
vtok = spacz.otp_login(vendor_phone.replace("+91", ""))["accessToken"]
try:
    call("POST", "/api/payments/pay-at-hall/verify-code", {"paymentId": p4["paymentId"], "code": "000000"}, token=vtok); check("wrong code rejected", False)
except ApiError as e:
    check("wrong code rejected", e.status == 422, f"{e.status} {e.code}")
vc = call("POST", "/api/payments/pay-at-hall/verify-code", {"paymentId": p4["paymentId"], "code": p4["verificationCode"]}, token=vtok)
check("vendor verifies the code", vc is not None)
check("still not paid until vendor records collection", call("GET", f"/api/bookings/{b4['id']}", token=tok4)["status"] == "PENDING")
call("POST", f"/api/payments/pay-at-hall/{p4['paymentId']}/confirm", token=vtok)
check("vendor confirms collection -> booking CONFIRMED", call("GET", f"/api/bookings/{b4['id']}", token=tok4)["status"] == "CONFIRMED")
check("Pay-at-Hall payment SUCCESS", call("GET", f"/api/payments/{p4['paymentId']}", token=tok4)["status"] == "SUCCESS")
vb = call("GET", "/api/vendors/me/bookings?size=50", token=vtok)
check("booking visible in the partner's bookings (CONFIRMED)", any(x["booking"]["id"] == b4["id"] and x["booking"]["status"] == "CONFIRMED" for x in vb["content"]))

# ── 8. concurrency, seat release on cancel, partner-blocked seats ─────────────────────────────────
s5, e5 = dates(17)
seat5 = free_seats(s5, e5)[0]["seatId"]
toks = [spacz.new_student(f"Race{i}")[1] for i in range(2)]
res = []
def race(t):
    try: res.append(("ok", book(t, seat5, s5, e5)["id"]))
    except ApiError as e: res.append((e.code, None))
th = [threading.Thread(target=race, args=(t,)) for t in toks]; [t.start() for t in th]; [t.join() for t in th]
winners = [r for r in res if r[0] == "ok"]
check("concurrent booking of one seat -> exactly one wins", len(winners) == 1 and any(r[0] == "SEAT_UNAVAILABLE" for r in res), str(res))
check("held seat shows as unavailable to others", seat_state(seat5, s5, e5) == ("AVAILABLE", False))
win_tok = toks[[i for i, r in enumerate(res) if r[0] == "ok"][0]] if len(res) == 2 else toks[0]
# results list order is append order, so find token by trying the cancel with each
for t in toks:
    try: call("POST", f"/api/bookings/{winners[0][1]}/cancel", {"reason": "test"}, token=t); break
    except ApiError: pass
check("cancelling releases the seat", seat_state(seat5, s5, e5) == ("AVAILABLE", True))
try:
    call("POST", "/api/bookings", {"studyHallId": HALL, "seatId": seat5, "plan": "DAILY", "startDate": (datetime.date.today() - datetime.timedelta(days=1)).isoformat(), "endDate": s5}, token=toks[0])
    check("past start date rejected by the server", False)
except ApiError as e:
    check("past start date rejected by the server", e.code == "INVALID_DATE_RANGE", e.code)

passed = sum(ok for _, ok in results)
print(f"\n{passed}/{len(results)} checks passed")
json.dump({"hold_test": {"token": None}}, open("last_run.json", "w"))
