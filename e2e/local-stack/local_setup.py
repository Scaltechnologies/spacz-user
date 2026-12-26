"""Creates an approved partner with one live hall in the LOCAL stack, through the public APIs."""
import json, os, time
from spacz import call, otp_login, phone

ADMIN = {"email": os.environ.get("ADMIN_EMAIL", "spacz@admin.com"), "password": os.environ.get("ADMIN_PASSWORD", "123456")}


def admin_token():
    return call("POST", "/api/auth/login", ADMIN)["accessToken"]


def live_hall(admin, name, rows=8, columns=8, price=500):
    ph = phone()
    code = call("POST", "/api/auth/otp/request", {"phone": ph})["devCode"]
    vendor = call("POST", "/api/auth/otp/verify", {"phone": ph, "code": code, "role": "VENDOR", "businessName": name})
    token, vendor_id = vendor["accessToken"], vendor["user"]["id"]
    where = {"addressLine": "Plot 12, Ameerpet", "city": "Hyderabad", "state": "Telangana"}
    call("PUT", "/api/vendors/me", {"businessName": name, "contactName": "Ravi Kumar", "phone": "+91" + ph, **where}, token=token)
    call("POST", "/api/vendors/me/submit", token=token)
    hall = call("POST", "/api/studyhalls", {"name": name, **where, "latitude": 17.4375, "longitude": 78.4482,
                                             "pricePerDay": price, "openingTime": "06:00", "closingTime": "22:00"}, token=token)
    block = call("POST", f"/api/studyhalls/{hall['id']}/blocks", {"name": "Main", "totalRows": rows, "totalColumns": columns, "gaps": [],
                                                                   "dailyPrice": price, "monthlyPrice": price * 20, "amenityIds": []}, token=token)
    call("POST", f"/api/studyhalls/{hall['id']}/submit", token=token)
    call("POST", f"/api/admin/studyhalls/{hall['id']}/approve", token=admin)
    call("POST", f"/api/admin/vendors/{vendor_id}/approve", token=admin)
    return {"id": hall["id"], "name": name, "token": token, "refreshToken": vendor["refreshToken"], "phone": ph, "vendorId": vendor_id, "seats": [s["id"] for s in block["seats"]]}


if __name__ == "__main__":
    print(json.dumps(live_hall(admin_token(), f"Local Hall {int(time.time())}")))
