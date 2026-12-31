import base64
import os

base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fav_png = os.path.join(base_dir, 'public', 'favicon.png')
fav_svg = os.path.join(base_dir, 'public', 'favicon.svg')

with open(fav_png, 'rb') as f:
    b64 = base64.b64encode(f.read()).decode('utf-8')

svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <rect width="100" height="100" fill="#000000" rx="20"/>
  <image href="data:image/png;base64,{b64}" width="100" height="100" preserveAspectRatio="xMidYMid meet"/>
</svg>'''

with open(fav_svg, 'w', encoding='utf-8') as f:
    f.write(svg_content)

print('Updated favicon.svg successfully!')
