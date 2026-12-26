"""Seat holds, unfinished payments, coupons and refunds against the LOCAL stack + the Razorpay mock.

Needs PAYMENT_REFUNDS_ENABLED=true on studyhall-service. Deadlines are not waited for: the script moves the stored
deadline of its own test booking into the past and lets the server's own jobs act on it.
"""
import datetime, hashlib, hmac, json, os, subprocess, sys, threading, time, urllib.request
import spacz
from local_setup import admin_token, live_hall
from spacz import ApiError, call

SECRET, WEBHOOK_SECRET = "local-mock-key-secret-not-real", "local-mock-webhook-secret-not-real"
MOCK = os.environ.get("RAZORPAY_MOCK", "http://localhost:9010")
DB = os.environ.get("SPACZ_DB_CONTAINER", "spacz-postgres-1")
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail != "" and not ok else ""), flush=True)


def refused(name, code, fn, status=None):
    try:
        got = fn()
        check(name, False, f"accepted: {str(got)[:150]}")
    except ApiError as e:
        check(name, (code is None or e.code == code) and (status is None or e.status == status), f"{e.status} {e.code}")


def sql(q):
    r = subprocess.run(["docker", "exec", DB, "psql", "-U", "postgres", "-d", "spacz_studyhall", "-tAc", q], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return r.stdout.strip()


def until(fn, seconds=40):
    end = time.time() + seconds
    while True:
        v = fn()
        if v or time.time() > end:
            return v
        time.sleep(0.5)


def mock(path, body=None):
    req = urllib.request.Request(MOCK + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"}, method="POST" if body is not None else "GET")
    return json.loads(urllib.request.urlopen(req).read())


def webhook(event, entity_name, entity, event_id):
    raw = json.dumps({"event": event, "payload": {entity_name: {"entity": entity}}}).encode()
    sig = hmac.new(WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    req = urllib.request.Request(spacz.BASE + "/api/payments/webhook", data=raw, method="POST",
                                 headers={"Content-Type": "application/json", "X-Razorpay-Signature": sig, "x-razorpay-event-id": event_id})
    return urllib.request.urlopen(req).status


def together(fns):
    out = [None] * len(fns)
    def run(i):
        try: out[i] = ("ok", fns[i]())
        except ApiError as e: out[i] = (e.code, None)
    ts = [threading.Thread(target=run, args=(i,)) for i in range(len(fns))]
    [t.start() for t in ts]; [t.join() for t in ts]
    return out


admin = admin_token()
run = format(int(time.time()), "x").upper()
hall, other = live_hall(admin, f"E2E Hall {run}"), live_hall(admin, f"E2E Other {run}", 2, 2)
offer_hall = live_hall(admin, f"E2E Offers {run}", 2, 2)
seats = iter(hall["seats"])
start = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
later = (datetime.date.today() + datetime.timedelta(days=9)).isoformat()
end = (datetime.date.today() + datetime.timedelta(days=6)).isoformat()   # 2 days x 500 = 1000


def student(name): return spacz.new_student(name)[1]
def body(seat, coupon=None, h=hall):
    b = {"studyHallId": h["id"], "seatId": seat, "plan": "DAILY", "startDate": start, "endDate": end}
    return {**b, "couponCode": coupon} if coupon else b
def book(tok, seat=None, coupon=None, h=hall): return call("POST", "/api/bookings", body(seat or next(seats), coupon, h), token=tok)
def booking(tok, b): return call("GET", f"/api/bookings/{b['id']}", token=tok)
def pay(tok, b, method="ONLINE"):
    return call("POST", "/api/payments", {"bookingId": b["id"], "paymentMethod": method}, token=tok, headers={"Idempotency-Key": spacz.ikey()})
def payment(tok, p): return call("GET", f"/api/payments/{p['paymentId']}", token=tok)
def verify(tok, p, status="captured"):
    pid = mock("/mock/pay", {"order_id": p["gatewayOrderId"], "status": status})["payment_id"]
    sig = hmac.new(SECRET.encode(), f"{p['gatewayOrderId']}|{pid}".encode(), hashlib.sha256).hexdigest()
    return call("POST", f"/api/payments/{p['paymentId']}/verify", {"gatewayOrderId": p["gatewayOrderId"], "gatewayPaymentId": pid, "gatewaySignature": sig}, token=tok)
def cancel(tok, b): return call("POST", f"/api/bookings/{b['id']}/cancel", {"reason": "Plans changed"}, token=tok)
def paid_booking(tok, coupon=None):
    b = book(tok, coupon=coupon); verify(tok, pay(tok, b)); return booking(tok, b)
def minutes_left(b):
    return (datetime.datetime.fromisoformat(b["holdExpiresAt"].replace("Z", "+00:00")) - datetime.datetime.now(datetime.timezone.utc)).total_seconds() / 60
def coupon(code, **kw):
    now = datetime.datetime.now(datetime.timezone.utc)
    iso = lambda d: (now + datetime.timedelta(days=d)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return call("POST", "/api/admin/coupons", {"code": f"{code}{run}", "title": f"{code} test", "discountType": "FIXED", "discountValue": 100,
                                                "startsAt": iso(kw.pop("begin", -2)), "expiresAt": iso(kw.pop("end", 30)), "active": True, **kw}, token=admin)


def holds():
    print("\n-- Seat holds and unfinished payments")
    a, b = student("Hold"), student("Rival")
    seat = next(seats)
    bk = book(a, seat)
    check("choosing a payment holds the seat about 10 minutes", bk["holdType"] == "CHECKOUT" and 9 < minutes_left(bk) <= 10.1, minutes_left(bk))
    pah = pay(a, bk, "PAY_AT_HALL")
    bk = booking(a, bk)
    check("Pay at Hall holds the seat 15 minutes", bk["holdType"] == "PAY_AT_HALL" and 14 < minutes_left(bk) <= 15.1, minutes_left(bk))
    refused("nobody else can book it meanwhile", "SEAT_UNAVAILABLE", lambda: book(b, seat))
    sql(f"update payments set expires_at = now() - interval '1 second' where id = {pah['paymentId']}; update bookings set hold_expires_at = now() - interval '1 second' where id = {bk['id']}")
    check("after 15 minutes the server expires the booking", until(lambda: booking(a, bk)["status"] == "EXPIRED"), booking(a, bk)["status"])
    check("and the Pay at Hall payment", until(lambda: payment(a, pah)["status"] == "EXPIRED"), payment(a, pah)["status"])
    refused("the hall can no longer accept the old code", None, lambda: call("POST", "/api/payments/pay-at-hall/verify-code", {"paymentId": pah["paymentId"], "code": pah["verificationCode"]}, token=hall["token"]))
    check("someone else can book the seat", book(b, seat)["status"] == "PENDING")

    a = student("Hold2")   # one booking per student, hall and dates
    bk = book(a); on = pay(a, bk)
    check("an online payment uses its own hold", booking(a, bk)["holdType"] == "ONLINE_PAYMENT")
    sql(f"update bookings set hold_expires_at = now() - interval '20 minutes' where id = {bk['id']}")
    time.sleep(6)
    check("the clock alone does not release an online payment's seat", booking(a, bk)["status"] == "PENDING", booking(a, bk)["status"])
    mock("/mock/pay", {"order_id": on["gatewayOrderId"], "status": "captured"})
    sql(f"update payments set expires_at = now() - interval '1 second' where id = {on['paymentId']}")
    check("paid but the app never reported it: the server asks the gateway and confirms", until(lambda: booking(a, bk)["status"] == "CONFIRMED"), booking(a, bk)["status"])

    a, b, seat = student("Hold3"), student("Rival2"), next(seats)
    bk = book(a, seat); on = pay(a, bk)
    sql(f"update payments set expires_at = now() - interval '1 second' where id = {on['paymentId']}; update bookings set hold_expires_at = now() - interval '1 second' where id = {bk['id']}")
    check("never paid: the gateway is asked, then the seat is released", until(lambda: booking(a, bk)["status"] == "EXPIRED"), booking(a, bk)["status"])
    check("someone else can book that seat too", book(b, seat)["status"] == "PENDING")

    bk = book(a); on = pay(a, bk)
    c = call("POST", f"/api/payments/{on['paymentId']}/cancel", token=a)
    check("closing the gateway: payment CANCELLED, booking not confirmed", c["status"] == "CANCELLED" and booking(a, bk)["status"] == "PENDING", c["status"])
    check("nothing is recorded as paid", call("GET", f"/api/payments/transactions?bookingId={bk['id']}", token=a)["totalElements"] == 0)
    on2 = pay(a, bk)
    f = verify(a, on2, "failed")
    check("declined by the bank: never SUCCESS, booking not confirmed", f["status"] != "SUCCESS" and booking(a, bk)["status"] == "PENDING", f["status"])

    # Declined card, then a UPI payment from the same Razorpay window that the bank is still working on.
    a, b, seat = student("Hold4"), student("Rival3"), next(seats)
    bk = book(a, seat); on = pay(a, bk); verify(a, on, "failed"); time.sleep(1.2)
    upi = mock("/mock/pay", {"order_id": on["gatewayOrderId"], "status": "created"})["payment_id"]
    refused("no second charge over a payment still in progress", "PAYMENT_ALREADY_PROCESSING", lambda: call("POST", f"/api/payments/{on['paymentId']}/retry", token=a))
    sql(f"update bookings set hold_expires_at = now() - interval '1 second' where id = {bk['id']}")
    time.sleep(6)
    now = booking(a, bk)
    check("hold over, bank still working: the seat is kept and the app is told", now["status"] == "PENDING" and now["releaseCheckPending"], (now["status"], now["releaseCheckPending"]))
    refused("nobody else gets that seat", "SEAT_UNAVAILABLE", lambda: book(b, seat))
    mock("/mock/pay", {"order_id": on["gatewayOrderId"], "status": "captured"})
    check("the money arrives: confirmed without any app or webhook", until(lambda: booking(a, bk)["status"] == "CONFIRMED"), booking(a, bk)["status"])

    a, b, seat = student("Hold5"), student("Rival4"), next(seats)
    bk = book(a, seat); on = pay(a, bk)
    call("POST", f"/api/payments/{on['paymentId']}/cancel", token=a)
    time.sleep(4)
    check("cancelled payment: the seat stays held for the rest of the time", booking(a, bk)["status"] == "PENDING")
    refused("and stays taken for others", "SEAT_UNAVAILABLE", lambda: book(b, seat))
    sql(f"update bookings set hold_expires_at = now() - interval '1 second' where id = {bk['id']}")
    check("time over and nothing paid at the gateway: released", until(lambda: booking(a, bk)["status"] == "EXPIRED"), booking(a, bk)["status"])
    check("the next student can book it", book(b, seat)["status"] == "PENDING")

    seat = next(seats)
    got = together([lambda t=t: book(t, seat) for t in [student(f"R{i}") for i in range(5)]])
    check("five people book one seat at once: exactly one gets it", sum(g[0] == "ok" for g in got) == 1 and sum(g[0] == "SEAT_UNAVAILABLE" for g in got) == 4, [g[0] for g in got])


def coupons():
    print("\n-- Coupons")
    a, b = student("Coupon"), student("Coupon2")
    pct = coupon("PCT", discountType="PERCENTAGE", discountValue=20, maxDiscount=150)
    fixed = coupon("FIX", perUserLimit=1)
    q = lambda c, t=a: call("POST", "/api/bookings/quote", {**body(hall["seats"][-1], c), "startDate": later, "endDate": later}, token=t)
    full, r = q(None), q(pct["code"].lower())   # one day later on: 500, so the 20% stay below the cap
    big = call("POST", "/api/bookings/quote", body(hall["seats"][-1], pct["code"]), token=b)
    check("percentage coupon: 20% of 500 = 100", float(r["couponDiscount"]) == 100 and float(full["totalPrice"]) - float(r["totalPrice"]) == 100, r.get("couponDiscount"))
    check("and capped: 20% of 1000 = 200, at most 150", float(big["couponDiscount"]) == 150, big["couponDiscount"])
    check("fixed coupon", float(q(fixed["code"])["couponDiscount"]) == 100)
    refused("unknown code", None, lambda: q("NOPE" + run), 422)
    refused("an already expired coupon cannot be created", "COUPON_ALREADY_EXPIRED", lambda: coupon("PAST", begin=-10, end=-1))
    old = coupon("OLD")
    sql(f"update coupons set expires_at = now() - interval '1 second' where id = {old['id']}")
    refused("expired, although still switched on", "COUPON_EXPIRED", lambda: q(old["code"]))
    refused("not started", "COUPON_NOT_STARTED", lambda: q(coupon("SOON", begin=2)["code"]))
    refused("inactive", None, lambda: q(coupon("OFF", active=False)["code"]), 422)
    refused("minimum amount", "COUPON_MIN_AMOUNT", lambda: q(coupon("MIN", minBookingAmount=5000)["code"]))
    refused("only for another hall", None, lambda: q(coupon("HALL", studyHallIds=[other["id"]])["code"]), 422)
    refused("only for monthly bookings", None, lambda: q(coupon("MON", applicablePlan="MONTHLY")["code"]), 422)
    refused("a student cannot create coupons", None, lambda: call("POST", "/api/admin/coupons", {}, token=a), 403)
    refused("a partner cannot create coupons", None, lambda: call("POST", "/api/admin/coupons", {}, token=hall["token"]), 403)
    refused("more than 100 percent", None, lambda: coupon("BAD", discountType="PERCENTAGE", discountValue=101), 400)
    refused("duplicate code", "COUPON_CODE_EXISTS", lambda: coupon("PCT"))
    av = {c["code"]: c for c in call("GET", f"/api/coupons/available?studyHallId={hall['id']}&plan=DAILY&amount=1000", token=a)}
    check("available coupons: usable ones with a discount, expired never", av[pct["code"]]["eligible"] and "OLD" + run not in av and "OFF" + run not in av, list(av))

    bk = book(a, coupon=fixed["code"])
    check("booking stores the coupon and its discount", bk["couponCode"] == fixed["code"] and float(bk["couponDiscount"]) == 100)
    bk2 = call("DELETE", f"/api/bookings/{bk['id']}/coupon", token=a)
    check("removing it restores the price", bk2["couponCode"] is None and float(bk2["totalPrice"]) - float(bk["totalPrice"]) == 100)
    refused("someone else cannot change my booking's coupon", None, lambda: call("PUT", f"/api/bookings/{bk['id']}/coupon", {"code": fixed["code"]}, token=b), None)
    bk = call("PUT", f"/api/bookings/{bk['id']}/coupon", {"code": fixed["code"]}, token=a)
    p = pay(a, bk)
    check("the payment is for the discounted price", float(p["amount"]) == float(bk["totalPrice"]), p["amount"])
    refused("no coupon change while a payment is open", None, lambda: call("DELETE", f"/api/bookings/{bk['id']}/coupon", token=a), 409)
    verify(a, p, "failed")
    check("a failed payment does not use the coupon up", sql(f"select status from coupon_redemptions where booking_id={bk['id']} order by id desc limit 1") == "RESERVED")
    verify(a, pay(a, bk))
    check("paid: used exactly once", sql(f"select count(*) from coupon_redemptions where booking_id={bk['id']} and status='REDEEMED'") == "1")
    refused("per-student limit", "COUPON_ALREADY_USED", lambda: q(fixed["code"]), 422)
    check("another student still can", float(q(fixed["code"], b)["couponDiscount"]) == 100)

    last = coupon("LAST", totalUsageLimit=1)
    ts = [student(f"L{i}") for i in range(5)]
    st = [next(seats) for _ in ts]
    got = together([lambda t=t, s=s: book(t, s, last["code"]) for t, s in zip(ts, st)])
    check("five students race for the last use: exactly one gets it", sum(g[0] == "ok" for g in got) == 1, [g[0] for g in got])
    i = next(i for i, g in enumerate(got) if g[0] == "ok")
    cancel(ts[i], got[i][1])
    check("cancelling before paying gives the use back", book(ts[(i + 1) % 5], coupon=last["code"])["couponCode"] == last["code"])

    view = call("GET", f"/api/admin/coupons/{fixed['id']}", token=admin)
    check("admin sees uses and total discount", view["redeemedCount"] == 1 and float(view["totalDiscount"]) == 100, view)
    check("admin redemption history names the student", call("GET", f"/api/admin/coupons/redemptions?couponId={fixed['id']}&status=REDEEMED", token=admin)["totalElements"] == 1)
    mine = {c["code"]: c for c in call("GET", "/api/vendors/me/coupons", token=hall["token"])}
    check("partner sees coupons of own halls only", fixed["code"] in mine and "HALL" + run not in mine)
    red = call("GET", f"/api/vendors/me/coupons/redemptions?couponId={fixed['id']}", token=hall["token"])["content"]
    check("partner sees which booking used it and the real discount", any(r["bookingId"] == bk["id"] and float(r["discountAmount"]) == 100 for r in red))
    check("another partner sees none of those bookings", call("GET", f"/api/vendors/me/coupons/redemptions?couponId={fixed['id']}", token=other["token"])["totalElements"] == 0)
    refused("a student cannot open the partner list", None, lambda: call("GET", "/api/vendors/me/coupons", token=a), 403)
    call("PATCH", f"/api/admin/coupons/{pct['id']}/active", {"active": False}, token=admin)
    refused("deactivated: refused at once", None, lambda: q(pct["code"]), 422)
    call("PATCH", f"/api/admin/coupons/{pct['id']}/active", {"active": True}, token=admin)
    call("DELETE", f"/api/admin/coupons/{pct['id']}", token=admin)
    refused("archived: refused", None, lambda: q(pct["code"]), 422)
    check("archived coupons keep their record", call("GET", f"/api/admin/coupons/{pct['id']}", token=admin)["archived"])


def refunds():
    print("\n-- Refunds")
    a, b = student("Refund"), student("Stranger")
    elig = lambda bk, t=a: call("GET", f"/api/refunds/eligibility?bookingId={bk['id']}", token=t)
    ask = lambda bk, t=a: call("POST", "/api/refunds", {"bookingId": bk["id"], "reason": "Moved to another city"}, token=t)
    get = lambda r, t=a: call("GET", f"/api/refunds/{r['id']}", token=t)
    approve = lambda r, amount: call("POST", f"/api/admin/refunds/{r['id']}/approve", {"amount": amount}, token=admin)
    status_is = lambda r, s: until(lambda: get(r)["status"] == s)
    used = coupon("RFD", perUserLimit=1)
    bk = paid_booking(a, used["code"])
    check("confirmed booking: not eligible, with a reason", not elig(bk)["eligible"] and elig(bk)["code"] == "BOOKING_NOT_CANCELLED" and elig(bk)["message"])
    refused("and a request is refused", "REFUND_NOT_ELIGIBLE", lambda: ask(bk))
    cancel(a, bk)
    e = elig(bk)
    check("cancelling refunds nothing by itself", e["eligible"] and e["refund"] is None and sql(f"select count(*) from payment_refunds where booking_id={bk['id']}") == "0")
    check("the most that can come back is what was paid", float(e["maxAmount"]) == float(bk["totalPrice"]), e["maxAmount"])
    refused("someone else cannot see the eligibility", None, lambda: elig(bk, b), 404)
    refused("someone else cannot ask", None, lambda: ask(bk, b))
    got = together([lambda: ask(bk) for _ in range(4)])
    check("four requests at once: one refund", sum(g[0] == "ok" for g in got) == 1 and sql(f"select count(*) from payment_refunds where booking_id={bk['id']}") == "1", [g[0] for g in got])
    r = next(g[1] for g in got if g[0] == "ok")
    check("student sees Requested, no amount yet", r["status"] == "REQUESTED" and r["amount"] is None)
    refused("someone else cannot open it", None, lambda: get(r, b), 404)
    refused("a student cannot approve", None, lambda: call("POST", f"/api/admin/refunds/{r['id']}/approve", {"amount": 1}, token=a), 403)
    refused("a partner cannot approve", None, lambda: call("POST", f"/api/admin/refunds/{r['id']}/approve", {"amount": 1}, token=hall["token"]), 403)
    refused("more than was paid is refused", None, lambda: approve(r, float(bk["totalPrice"]) + 1), 422)
    mock("/mock/refund-mode", {"mode": "pending"})
    approve(r, 300)
    check("approved: handed to the gateway, Processing", status_is(r, "PROCESSING"), get(r)["status"])
    refused("approving twice is refused", None, lambda: approve(r, 300), 409)
    check("one gateway refund of exactly 300.00", [x["amount"] for x in mock("/mock/state")["refunds"].values() if x["notes"].get("refundReference") == r["refundReference"]] == [30000])
    gid = next(x["id"] for x in mock("/mock/state")["refunds"].values() if x["notes"].get("refundReference") == r["refundReference"])
    entity = mock("/mock/refund", {"refund_id": gid, "status": "processed"})
    check("refund webhook accepted", webhook("refund.processed", "refund", entity, "evt_" + gid) == 200)
    check("duplicate refund webhook accepted", webhook("refund.processed", "refund", entity, "evt_" + gid) == 200 and webhook("refund.processed", "refund", entity, "evt2_" + gid) == 200)
    check("Successful", status_is(r, "SUCCESSFUL"))
    v = get(r)
    check("history shows every step", [h["status"] for h in v["history"]] == ["REQUESTED", "PENDING", "PROCESSING", "SUCCESSFUL"], [h["status"] for h in v["history"]])
    check("one ledger refund of 300", sql(f"select count(*)||' '||sum(amount) from payment_transactions where booking_id={bk['id']} and type='REFUND'") == "1 300.00")
    check("the wallet is reduced in proportion", sql(f"select sum(amount) from vendor_wallet_entries where booking_id={bk['id']} and type='BOOKING_REFUND'") == "-300.00",
          sql(f"select type||' '||amount from vendor_wallet_entries where booking_id={bk['id']}"))
    check("the coupon stays used after a refund", sql(f"select status from coupon_redemptions where booking_id={bk['id']}") == "REDEEMED")
    refused("no second request for the same booking", None, lambda: ask(bk))

    bk2 = paid_booking(a); cancel(a, bk2); r2 = ask(bk2)
    call("POST", f"/api/admin/refunds/{r2['id']}/reject", {"reason": "Cancelled after the agreed date"}, token=admin)
    v = get(r2)
    check("rejected: the student sees why", v["status"] == "REJECTED" and v["rejectionReason"] == "Cancelled after the agreed date")
    refused("a rejected request cannot be approved", None, lambda: approve(r2, 10), 409)

    mock("/mock/refund-mode", {"mode": "refuse"})
    bk3 = paid_booking(a); cancel(a, bk3); r3 = ask(bk3); approve(r3, float(bk3["totalPrice"]))
    check("the gateway refuses: Failed, not refunded", status_is(r3, "FAILED") and payment(a, {"paymentId": sql(f"select id from payments where booking_id={bk3['id']}")})["status"] == "SUCCESS", get(r3)["status"])
    mock("/mock/refund-mode", {"mode": "processed"})
    call("POST", f"/api/admin/refunds/{r3['id']}/retry", token=admin)
    check("retry: full refund Successful", status_is(r3, "SUCCESSFUL"))
    check("full refund marks the payment refunded, once", sql(f"select status||' '||refunded_amount from payments where booking_id={bk3['id']}") == f"REFUNDED {float(bk3['totalPrice']):.2f}" and
          len([x for x in mock("/mock/state")["refunds"].values() if x["notes"].get("refundReference") == r3["refundReference"]]) == 1)
    refused("a finished refund cannot be retried", None, lambda: call("POST", f"/api/admin/refunds/{r3['id']}/retry", token=admin), 409)

    bk4 = book(a); cancel(a, bk4)
    check("never paid: not eligible", elig(bk4)["code"] == "NO_PAYMENT")
    bk5 = book(a); p5 = pay(a, bk5, "PAY_AT_HALL")
    call("POST", "/api/payments/pay-at-hall/verify-code", {"paymentId": p5["paymentId"], "code": p5["verificationCode"]}, token=hall["token"])
    call("POST", f"/api/payments/pay-at-hall/{p5['paymentId']}/confirm", token=hall["token"])
    check("hall confirms the cash: booking confirmed", booking(a, bk5)["status"] == "CONFIRMED")
    cancel(a, bk5)
    check("paid at the hall: not eligible online, with a reason", elig(bk5)["code"] == "PAID_AT_HALL", elig(bk5)["code"])
    bk6 = paid_booking(a); cancel(a, bk6)
    r6 = call("POST", "/api/admin/refunds", {"bookingId": bk6["id"], "amount": 200, "reason": "Goodwill"}, token=admin)
    check("an admin can start a refund without a request", until(lambda: call("GET", f"/api/admin/refunds/{r6['id']}", token=admin)["status"] == "SUCCESSFUL"))

    check("student's refund list", call("GET", "/api/refunds/me", token=a)["totalElements"] == 4)
    vl = call("GET", "/api/vendors/me/refunds", token=hall["token"])
    check("partner sees the refunds of own halls", {r["id"], r2["id"], r3["id"], r6["id"]} <= {x["id"] for x in vl["content"]})
    check("partner filters by booking and by status", [x["id"] for x in call("GET", f"/api/vendors/me/refunds?bookingId={bk2['id']}", token=hall["token"])["content"]] == [r2["id"]]
          and all(x["status"] == "REJECTED" for x in call("GET", "/api/vendors/me/refunds?status=REJECTED", token=hall["token"])["content"]))
    check("another partner sees none", call("GET", "/api/vendors/me/refunds", token=other["token"])["totalElements"] == 0)
    refused("nor one by its number", None, lambda: call("GET", f"/api/vendors/me/refunds/{r['id']}", token=other["token"]), 404)
    al = call("GET", f"/api/admin/refunds?q={r['refundReference']}", token=admin)["content"]
    check("admin finds a refund by reference", [x["id"] for x in al] == [r["id"]])
    log = until(lambda: [x["action"] for x in call("GET", "/api/admin/audit-logs?size=100", token=admin)["content"]])
    check("admin actions are in the audit log", {"REFUND_APPROVED", "REFUND_REJECTED", "REFUND_RETRIED", "REFUND_INITIATED", "COUPON_CREATED"} <= set(log), set(log))
    seen = lambda t: {n["data"].get("screen") for n in call("GET", "/api/notifications/inbox?size=50", token=t)["content"] if n.get("data")}
    check("student, partner and admin are notified", "refunds" in seen(a) and "vendor-refunds" in seen(hall["token"]) and "admin-refunds" in seen(admin), (seen(a), seen(hall["token"]), seen(admin)))
    refused("without logging in nothing opens", None, lambda: call("GET", "/api/refunds/me"), 401)
    try:
        req = urllib.request.Request(spacz.BASE + "/api/payments/webhook", data=b'{"event":"refund.processed"}', method="POST", headers={"Content-Type": "application/json", "X-Razorpay-Signature": "forged"})
        urllib.request.urlopen(req); check("a forged refund webhook is rejected", False)
    except urllib.error.HTTPError as ex:
        check("a forged refund webhook is rejected", ex.code in (400, 401), ex.code)


def offer(title, amount, stacking=False):
    """An automatic offer for this run's hall only."""
    o = call("POST", "/api/admin/offers", {"title": f"{title} {run}", "discountType": "FLAT", "discountValue": amount, "startAt": "2026-01-01T00:00:00Z",
                                           "endAt": "2036-01-01T00:00:00Z", "targetType": "STUDY_HALLS", "targetIds": [offer_hall["id"]]}, token=admin)
    return call("PATCH", f"/api/admin/offers/{o['id']}/coupon-stacking", {"allowed": True}, token=admin) if stacking else o


def stacking():
    print("\n-- Coupons and automatic offers")
    big, small = coupon("BIG", discountValue=300)["code"], coupon("SMALL", discountValue=100)["code"]
    o = offer("Welcome", 200)
    check("a new offer does not combine with coupons", o["couponStackingAllowed"] is False)
    a, seat = student("Stack"), offer_hall["seats"][0]
    quote = lambda c=None: call("POST", "/api/bookings/quote", body(seat, c, offer_hall), token=a)
    check("the offer applies by itself", quote()["totalPrice"] == 800, quote()["totalPrice"])
    q = quote(big)
    check("a better coupon replaces the offer, not both", q["totalPrice"] == 700 and q["offerTitle"] is None and q["replacedOfferTitle"] == o["title"], q)
    refused("a coupon worth less than the offer is refused", "COUPON_NOT_COMBINABLE", lambda: quote(small))
    bk = book(a, seat, None, offer_hall)
    bk = call("PUT", f"/api/bookings/{bk['id']}/coupon", {"code": big}, token=a)
    check("the same on a held booking", bk["totalPrice"] == 700, bk["totalPrice"])
    bk = call("DELETE", f"/api/bookings/{bk['id']}/coupon", token=a)
    check("removing the coupon brings the offer back", bk["totalPrice"] == 800 and bk["offerTitle"] == o["title"], bk["totalPrice"])
    refused("only an admin can allow stacking", None, lambda: call("PATCH", f"/api/admin/offers/{o['id']}/coupon-stacking", {"allowed": True}, token=a), 403)
    call("PATCH", f"/api/admin/offers/{o['id']}/coupon-stacking", {"allowed": True}, token=admin)
    b, seat = student("Stack2"), offer_hall["seats"][1]
    bk = book(b, seat, small, offer_hall)
    check("allowed by the admin: both discounts", bk["totalPrice"] == 700 and bk["discountAmount"] == 300 and bk["couponDiscount"] == 100, bk["totalPrice"])
    verify(b, pay(b, bk))
    check("and that is the amount paid", sql(f"select status||' '||final_amount from payments where booking_id={bk['id']}") == "SUCCESS 700.00")


def rules():
    """Changes the rules for the whole stack, so it runs alone and puts them back."""
    print("\n-- Cancellation and refund rules, transfers")
    before = call("GET", "/api/admin/refunds/policy", token=admin)
    policy = lambda **kw: call("PUT", "/api/admin/refunds/policy", {**{k: before[k] for k in ("studentCancellationEnabled", "cancelMinNoticeHours", "refundRequestsEnabled",
                               "refundMinNoticeHours", "refundRequestWindowDays")}, **kw}, token=admin)
    elig = lambda t, b: call("GET", f"/api/refunds/eligibility?bookingId={b['id']}", token=t)
    ask = lambda t, b: call("POST", "/api/refunds", {"bookingId": b["id"], "reason": "Plans changed"}, token=t)
    try:
        a = student("Rules"); bk = paid_booking(a)          # starts in 5 days
        refused("students cannot change the rules", None, lambda: call("PUT", "/api/admin/refunds/policy", {}, token=a), 403)
        policy(studentCancellationEnabled=False)
        refused("cancellation switched off: refused by the server", "CANCELLATION_DISABLED", lambda: cancel(a, bk))
        policy(cancelMinNoticeHours=240)
        refused("too late to cancel", "CANCELLATION_TOO_LATE", lambda: cancel(a, bk))
        policy(refundMinNoticeHours=240)
        check("told before cancelling that there is no refund", "cannot request a refund" in elig(a, bk)["cancellation"]["refundOutlook"])
        cancel(a, bk)
        check("cancelled too late for a refund", elig(a, bk)["code"] == "CANCELLED_TOO_LATE", elig(a, bk)["code"])
        refused("and the request is refused", "REFUND_NOT_ELIGIBLE", lambda: ask(a, bk))
        start_refund = lambda **kw: call("POST", "/api/admin/refunds", {"bookingId": bk["id"], "amount": 100, "reason": "Goodwill", **kw}, token=admin)
        refused("an admin cannot do it by accident either", "REFUND_OUTSIDE_RULES", start_refund)
        refused("an exception never exceeds the amount paid", "INVALID_REFUND_AMOUNT", lambda: start_refund(amount=float(bk["totalPrice"]) + 1, outsideRules=True))
        x = start_refund(outsideRules=True)
        check("an explicit exception works and is in the history", "exception" in x["history"][0]["note"], x["history"])
        policy(refundRequestsEnabled=False)
        b = student("Rules2"); bk = paid_booking(b); cancel(b, bk)
        check("requests switched off", elig(b, bk)["code"] == "REFUND_REQUESTS_DISABLED")
        policy()
        check("switched on again", elig(b, bk)["eligible"])

        payer, (_, holder, h) = student("Payer"), spacz.new_student("Holder")
        bk = paid_booking(payer)
        sid = call("GET", "/api/users/me", token=holder)["spaczId"]
        t = call("POST", f"/api/bookings/{bk['id']}/transfer", {"spaczId": sid}, token=payer)
        call("POST", f"/api/vendors/me/transfers/{t['id']}/approve", token=hall["token"])
        refused("after a transfer the payer cannot cancel it", None, lambda: cancel(payer, bk), 404)
        cancel(holder, bk)
        check("the new holder cannot ask for the money", elig(holder, bk)["code"] == "NOT_THE_PAYER", elig(holder, bk)["code"])
        refused("not even directly", "REFUND_NOT_ELIGIBLE", lambda: ask(holder, bk))
        check("the person who paid can", elig(payer, bk)["eligible"])
        r = ask(payer, bk)
        call("POST", f"/api/admin/refunds/{r['id']}/approve", {"amount": float(bk["totalPrice"])}, token=admin)
        check("and gets it", until(lambda: call("GET", f"/api/refunds/{r['id']}", token=payer)["status"] == "SUCCESSFUL"))
        refused("the holder cannot open that refund", None, lambda: call("GET", f"/api/refunds/{r['id']}", token=holder), 404)
    finally:
        policy()
    log = [x["action"] for x in call("GET", "/api/admin/audit-logs?size=30", token=admin)["content"]]
    check("rule changes are in the audit log", "REFUND_POLICY_UPDATED" in log)


def safely(part):
    try:
        part()
    except Exception as ex:
        import traceback; traceback.print_exc()
        check(f"{part.__name__} finished", False, ex)


parts = [threading.Thread(target=safely, args=(part,)) for part in (holds, coupons, refunds, stacking)]
[t.start() for t in parts]; [t.join() for t in parts]
safely(rules)
print(f"\n{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
