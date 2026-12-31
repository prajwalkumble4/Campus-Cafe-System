import sqlite3

conn = sqlite3.connect('campus_cafe.db')
c = conn.cursor()

def add_col(table, col, col_type):
    try:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}")
        print(f"Added {col} to {table}")
    except Exception as e:
        print(f"{table}.{col}: {e}")

add_col('items', 'is_freshly_prepared', 'BOOLEAN DEFAULT 0')
add_col('items', 'stock_quantity', 'INTEGER DEFAULT 50')
add_col('orders', 'order_type', 'VARCHAR(50) DEFAULT "STANDARD"')
add_col('orders', 'event_title', 'VARCHAR(200)')
add_col('orders', 'department', 'VARCHAR(100)')
add_col('orders', 'event_time', 'VARCHAR(50)')
add_col('orders', 'packaging_type', 'VARCHAR(100)')
add_col('orders', 'special_instructions', 'VARCHAR(500)')

conn.commit()
conn.close()
print("Migration completed.")
