import urllib.request
import json

def post(url, payload, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), headers=headers, method='POST')
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def put(url, payload, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), headers=headers, method='PUT')
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def get(url, token=None):
    headers = {}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

print('--- 1. Login as Student ---')
student_auth = post('http://localhost:8000/auth/login', {'email': 'student@campus.edu', 'password': 'student123'})
student_token = student_auth['access_token']
print('Student logged in:', student_auth['user']['name'])

print('--- 2. Create Order (Server-side Math: 2x Samosa @ Rs.30 + 1x Masala Chai @ Rs.20 = Rs.80) ---')
order_payload = {
    'items': [{'item_id': 1, 'quantity': 2}, {'item_id': 5, 'quantity': 1}],
    'payment_method': 'CASH'
}
order = post('http://localhost:8000/orders/', order_payload, student_token)
print(f"Order created! ID: #{order['id']}, Status: {order['status']}, OTP: {order['otp']}, Total: Rs.{order['total_amount']}")
assert order['total_amount'] == 80.0, f"Expected 80.0, got {order['total_amount']}"
assert len(order['otp']) == 4, "OTP must be 4 digits"
assert order['status'] == 'PREPARING', "Status must be PREPARING"

print('--- 3. Login as Admin ---')
admin_auth = post('http://localhost:8000/auth/login', {'email': 'admin@cafe.edu', 'password': 'admin123'})
admin_token = admin_auth['access_token']
print('Admin logged in:', admin_auth['user']['name'])

print('--- 4. Admin moves order to READY_FOR_PICKUP ---')
updated_order = put(f"http://localhost:8000/orders/{order['id']}/status", {'status': 'READY_FOR_PICKUP'}, admin_token)
print(f"Updated status: {updated_order['status']}")
assert updated_order['status'] == 'READY_FOR_PICKUP'

print('--- 5. Admin verifies OTP in Numpad Modal ---')
verify_res = post('http://localhost:8000/orders/verify-otp', {'otp': order['otp']}, admin_token)
print(f"OTP verification: valid={verify_res['valid']}, message='{verify_res['message']}'")
print(f"Collect Cash Alert: {verify_res['collect_cash']}, Amount: Rs.{verify_res['cash_amount']}")
assert verify_res['valid'] is True
assert verify_res['collect_cash'] is True
assert verify_res['cash_amount'] == 80.0

print('--- 6. Admin completes handover ---')
completed = post(f"http://localhost:8000/orders/{order['id']}/complete-handover", {}, admin_token)
print(f"Final order status: {completed['status']}")
assert completed['status'] == 'COMPLETED'

print('\n======================================================')
print('  SUCCESS! ALL CORE LOGIC & CONSTRAINTS FULLY VERIFIED ')
print('======================================================')
