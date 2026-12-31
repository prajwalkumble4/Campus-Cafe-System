import re

file_path = r'frontend/src/api/offlineStore.js'
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Replace DEFAULT_CAFES = [...] and DEFAULT_ITEMS = [...]
new_cafes_and_items = '''export const DEFAULT_CAFES = [];

export const DEFAULT_ITEMS = [];

// Pre-seeded Real Accounts & Authentication Store (Protected Admin Access Only)
export const DEFAULT_USERS = [
  // Campus Admin: Dr. Ramesh Rao (Campus Food Services Directorate)
  {
    id: 1,
    username: 'campusadmin@admin',
    aliases: ['admin', 'campusadmin', 'administrator', 'administrator@admin', 'admin_chief', 'admin@campuscafe.edu', 'campus.admin@gmail.com', 'admin@cafe.edu'],
    name: 'Dr. Ramesh Rao',
    email: 'campus.admin@gmail.com',
    phone: '+91 9876543210',
    passwords: ['Admin@123', 'admin123', 'admin', 'Admin@1234'],
    password: 'Admin@123',
    role: 'ADMIN',
    userType: 'Dean Administration',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
  },
  {
    id: 11,
    username: 'administrator@admin',
    aliases: ['administrator', 'admin'],
    name: 'Chief Administrator',
    email: 'administrator@admin.campus-cafe-system-7ce37.firebaseapp.com',
    phone: '+91 9876543211',
    passwords: ['Admin@123', 'admin123'],
    password: 'Admin@123',
    role: 'ADMIN',
    userType: 'Dean Administration',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
  },
];
'''

# Find the start of DEFAULT_CAFES and the start of DEFAULT_ORDERS
start_idx = content.find('export const DEFAULT_CAFES = [')
end_idx = content.find('export const DEFAULT_ORDERS = [')

if start_idx != -1 and end_idx != -1:
    content = content[:start_idx] + new_cafes_and_items + '\n' + content[end_idx:]
    print("Replaced DEFAULT_CAFES, DEFAULT_ITEMS, and DEFAULT_USERS successfully")
else:
    print(f"Error finding indices: start_idx={start_idx}, end_idx={end_idx}")

# Update initOfflineData version & logic
old_ver_match = re.search(r"const CURRENT_VERSION = ['\"][^'\"]+['\"];", content)
if old_ver_match:
    content = content.replace(old_ver_match.group(0), "const CURRENT_VERSION = 'v8_alpha_testing_clean_launch';")
    print("Updated CURRENT_VERSION")

# Update backup sanity check to not re-insert dummy items/cafes
content = re.sub(
    r"const storedItems = getStored\('campus_cafe_offline_items', null\);[\s\S]*?const storedCafes = getStored\('campus_cafe_cafes_list', null\);[\s\S]*?if \(!storedCafes \|\| !Array\.isArray\(storedCafes\) \|\| storedCafes\.length < 4\) \{[\s\S]*?\}",
    '''const storedItems = getStored('campus_cafe_offline_items', null);
  if (!storedItems || !Array.isArray(storedItems)) {
    setStored('campus_cafe_offline_items', [], false);
  }

  const storedCafes = getStored('campus_cafe_cafes_list', null);
  if (!storedCafes || !Array.isArray(storedCafes)) {
    setStored('campus_cafe_cafes_list', [], false);
  }''',
    content
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print("offlineStore.js written successfully!")
