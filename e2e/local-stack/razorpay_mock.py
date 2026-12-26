"""Local stand-in for the Razorpay REST API, for testing the SPACZ payment lifecycle without real keys.

Implements only what studyhall-service's RazorpayGateway calls:
  POST /v1/orders                      create an order
  GET  /v1/orders/{id}/payments        payments of an order
  GET  /v1/payments/{id}/refunds       refunds of a payment
  POST /v1/payments/{id}/refund        refund a payment
Test control (not Razorpay):
  POST /mock/pay {"order_id", "status": "captured"|"failed"|"created"}  -> simulate the customer paying
  POST /mock/refund-mode {"mode": "processed"|"pending"|"failed"|"refuse"}  -> what the next refunds do
  POST /mock/refund {"refund_id", "status"}  -> settle a pending refund
  GET  /mock/state
Credentials are throwaway test values shared with the local studyhall container only.
"""
import base64, json, secrets, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY_ID = "rzp_test_localmock"
KEY_SECRET = "local-mock-key-secret-not-real"
STATE = {"orders": {}, "payments": {}, "refunds": {}, "refund_mode": "processed"}
LOCK = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stdout.write("[mock] " + (fmt % args) + "\n"); sys.stdout.flush()

    def _send(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        if "chunked" in (self.headers.get("Transfer-Encoding") or "").lower():
            data = b""
            while True:
                size = int(self.rfile.readline().strip() or b"0", 16)
                if size == 0:
                    self.rfile.readline()
                    break
                data += self.rfile.read(size)
                self.rfile.readline()
            return json.loads(data or b"{}")
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    def _authorized(self):
        expected = "Basic " + base64.b64encode(f"{KEY_ID}:{KEY_SECRET}".encode()).decode()
        return self.headers.get("Authorization") == expected

    def do_GET(self):
        p = self.path.split("?")[0].rstrip("/").split("/")
        if self.path.startswith("/mock/state"):
            return self._send(200, STATE)
        if not self._authorized():
            return self._send(401, {"error": {"code": "BAD_REQUEST_ERROR", "description": "Authentication failed"}})
        with LOCK:
            if len(p) == 5 and p[2] == "orders" and p[4] == "payments":
                items = [x for x in STATE["payments"].values() if x["order_id"] == p[3]]
                return self._send(200, {"entity": "collection", "count": len(items), "items": items})
            if len(p) == 5 and p[2] == "payments" and p[4] == "refunds":
                items = [r for r in STATE["refunds"].values() if r["payment_id"] == p[3]]
                return self._send(200, {"entity": "collection", "count": len(items), "items": items})
        return self._send(404, {"error": {"description": "not found"}})

    def do_POST(self):
        p = self.path.split("?")[0].rstrip("/").split("/")
        body = self._body()
        if self.path.startswith("/mock/pay"):
            with LOCK:
                order = STATE["orders"].get(body.get("order_id"))
                if not order:
                    return self._send(404, {"error": "unknown order"})
                pid = "pay_" + secrets.token_hex(7)
                status = body.get("status", "captured")
                STATE["payments"][pid] = {
                    "id": pid, "entity": "payment", "order_id": order["id"], "amount": body.get("amount", order["amount"]),
                    "currency": order["currency"], "status": status, "method": "upi", "created_at": int(time.time()),
                    "error_code": None if status != "failed" else "BAD_REQUEST_ERROR",
                    "error_description": None if status != "failed" else "Payment declined by the bank (mock)",
                }
                if status == "captured":
                    order["status"] = "paid"
                return self._send(200, {"payment_id": pid})
        if self.path == "/mock/refund-mode":
            STATE["refund_mode"] = body["mode"]
            return self._send(200, {"mode": body["mode"]})
        if self.path == "/mock/refund":
            with LOCK:
                STATE["refunds"][body["refund_id"]]["status"] = body["status"]
                return self._send(200, STATE["refunds"][body["refund_id"]])
        if not self._authorized():
            return self._send(401, {"error": {"code": "BAD_REQUEST_ERROR", "description": "Authentication failed"}})
        with LOCK:
            if len(p) == 3 and p[2] == "orders":
                oid = "order_" + secrets.token_hex(7)
                STATE["orders"][oid] = {"id": oid, "entity": "order", "amount": body["amount"], "currency": body.get("currency", "INR"),
                                        "receipt": body.get("receipt"), "status": "created", "notes": body.get("notes")}
                return self._send(200, STATE["orders"][oid])
            if len(p) == 5 and p[2] == "payments" and p[4] == "refund":
                pay = STATE["payments"].get(p[3])
                if not pay:
                    return self._send(400, {"error": {"description": "payment not found"}})
                left = pay["amount"] - sum(r["amount"] for r in STATE["refunds"].values()
                                           if r["payment_id"] == p[3] and r["status"] != "failed")
                amount = body.get("amount", pay["amount"])
                if STATE["refund_mode"] == "refuse" or amount > left:
                    return self._send(400, {"error": {"code": "BAD_REQUEST_ERROR", "description": "Your account does not have enough balance to carry out the refund operation."
                                                      if amount <= left else "The total refund amount is greater than the refund payment amount"}})
                rid = "rfnd_" + secrets.token_hex(7)
                STATE["refunds"][rid] = {"id": rid, "entity": "refund", "payment_id": p[3], "amount": amount, "receipt": body.get("receipt"),
                                         "notes": body.get("notes") or {}, "status": STATE["refund_mode"], "created_at": int(time.time())}
                return self._send(200, STATE["refunds"][rid])
        return self._send(404, {"error": {"description": "not found"}})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 9010
    print(f"[mock] Razorpay mock on :{port}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
