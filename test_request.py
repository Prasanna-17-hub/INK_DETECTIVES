import requests
import io
from PIL import Image

# Create a small blank image suitable for uploading
img = Image.new('RGB', (100, 50), color = (73, 109, 137))
img_byte_arr = io.BytesIO()
img.save(img_byte_arr, format='PNG')
img_bytes = img_byte_arr.getvalue()

try:
    response = requests.post(
        'http://localhost:8000/predict',
        files={'file': ('test.png', img_bytes, 'image/png')}
    )
    print("Status:", response.status_code)
    print("JSON:", response.json())
except Exception as e:
    print("Error:", e)
