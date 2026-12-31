import sqlite3
import os

base_dir = r'c:\Users\ASUS\Desktop\Projects\Campus Cafe System'
dbs = [
    os.path.join(base_dir, 'campus_cafe.db'),
    os.path.join(base_dir, 'backend', 'campus_cafe.db')
]

for db in dbs:
    if os.path.exists(db):
        conn = sqlite3.connect(db)
        cur = conn.cursor()
        cur.execute('DELETE FROM order_items')
        cur.execute('DELETE FROM orders')
        cur.execute('DELETE FROM items')
        cur.execute("DELETE FROM users WHERE role != 'ADMIN'")
        conn.commit()
        cur.execute('SELECT count(*) FROM users')
        user_count = cur.fetchone()[0]
        cur.execute('SELECT count(*) FROM items')
        item_count = cur.fetchone()[0]
        conn.close()
        print(f"Purged {db}: remaining admin users = {user_count}, remaining items = {item_count}")
