# Upload API for Academic Systems

API สำหรับอัพโหลดและจัดการไฟล์สำหรับระบบต่างๆ ในองค์กร พร้อมระบบความปลอดภัย

## Features

- **API Key Authentication** - ต้องมี API Key ในการอัพโหลดและลบไฟล์
- **Rate Limiting** - จำกัดจำนวน request เพื่อป้องกัน DDoS
- **File Type Validation** - ตรวจสอบประเภทไฟล์ที่อนุญาต
- **File Size Limit** - จำกัดขนาดไฟล์
- **Auto Image Resize** - ย่อขนาดรูปภาพอัตโนมัติไม่เกิน 4K (3840x2160)
- **UUID Filenames** - ใช้ UUID เป็นชื่อไฟล์เพื่อความปลอดภัย
- **Path Sanitization** - ป้องกัน Path Traversal Attack

## Installation

```bash
# Clone repository
git clone <repository-url>
cd apiuploadForAcademic

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
nano .env

# Start server
npm start

# Or for development with auto-reload
npm run dev
```

## Configuration (.env)

```env
# Server
PORT=3000
API_DOMAIN=https://your-domain.com

# Database (MySQL)
DB_USER=root
DB_PASSWORD=your_password
DB_HOST=localhost
DB_NAME=uploadacademic
DB_PORT=3306

# Security - API Keys (comma separated)
API_KEYS=app1-secret-key,app2-secret-key,app3-secret-key

# Upload limits
MAX_FILE_SIZE_MB=50
ALLOWED_MIMETYPES=image/jpeg,image/png,image/gif,image/webp,application/pdf
```

## API Endpoints

### Health Check

```
GET /
```

Response:
```json
{
  "status": "ok",
  "message": "Upload API is running",
  "version": "2.0.0"
}
```

---

### Upload File (Multipart Form)

```
POST /upload
```

**Headers:**
| Header | Required | Description |
|--------|----------|-------------|
| `x-api-key` | Yes | API Key สำหรับ authentication |
| `Content-Type` | Yes | `multipart/form-data` |

**Body (form-data):**
| Field | Required | Description |
|-------|----------|-------------|
| `file` | Yes | ไฟล์ที่ต้องการอัพโหลด (รองรับหลายไฟล์) |
| `fromapp` | No | ชื่อแอพที่ส่งมา (default: "default") |
| `cizid` | No | รหัสผู้ใช้ (default: "anonymous") |

**Example (cURL):**
```bash
curl -X POST http://localhost:3000/upload \
  -H "x-api-key: your-api-key" \
  -F "file=@/path/to/image.jpg" \
  -F "fromapp=academic" \
  -F "cizid=user123"
```

**Example (JavaScript):**
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('fromapp', 'academic');
formData.append('cizid', 'user123');

const response = await fetch('http://localhost:3000/upload', {
  method: 'POST',
  headers: {
    'x-api-key': 'your-api-key'
  },
  body: formData
});

const result = await response.json();
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "file_id": "550e8400-e29b-41d4-a716-446655440000.jpg",
      "mimetype": "image/jpeg",
      "originalname": "photo.jpg",
      "url": "http://localhost:3000/download/academic/550e8400-e29b-41d4-a716-446655440000.jpg",
      "size": 245678,
      "fromapp": "academic",
      "citizen_id": "user123"
    }
  ]
}
```

---

### Upload Base64 Image

```
POST /upload/image
```

**Headers:**
| Header | Required | Description |
|--------|----------|-------------|
| `x-api-key` | Yes | API Key สำหรับ authentication |
| `Content-Type` | Yes | `application/json` |

**Body (JSON):**
```json
{
  "base64image": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "fromapp": "academic",
  "cizid": "user123"
}
```

**Example (JavaScript):**
```javascript
// Convert file to base64
const toBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = () => resolve(reader.result);
  reader.onerror = error => reject(error);
});

const base64 = await toBase64(fileInput.files[0]);

const response = await fetch('http://localhost:3000/upload/image', {
  method: 'POST',
  headers: {
    'x-api-key': 'your-api-key',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    base64image: base64,
    fromapp: 'academic',
    cizid: 'user123'
  })
});
```

---

### Download File

```
GET /download/:fromapp/:file_id
```

**No authentication required** - สามารถเข้าถึงได้โดยตรง

**Example:**
```
http://localhost:3000/download/academic/550e8400-e29b-41d4-a716-446655440000.jpg
```

---

### Delete File

```
DELETE /file/:file_id
```

**Headers:**
| Header | Required | Description |
|--------|----------|-------------|
| `x-api-key` | Yes | API Key |
| `fromapp` | Yes | ชื่อแอพ |
| `cizid` | No | รหัสผู้ใช้ (ถ้าต้องการระบุเจ้าของ) |

**Example (cURL):**
```bash
curl -X DELETE http://localhost:3000/file/550e8400-e29b-41d4-a716-446655440000.jpg \
  -H "x-api-key: your-api-key" \
  -H "fromapp: academic" \
  -H "cizid: user123"
```

**Response:**
```json
{
  "success": true,
  "message": "File 550e8400-e29b-41d4-a716-446655440000.jpg has been deleted"
}
```

---

## Error Responses

| HTTP Code | Error Code | Description |
|-----------|------------|-------------|
| 400 | `NO_FILE` | ไม่มีไฟล์ที่อัพโหลด |
| 400 | `INVALID_FORMAT` | รูปแบบ base64 ไม่ถูกต้อง |
| 400 | `INVALID_TYPE` | ประเภทไฟล์ไม่ได้รับอนุญาต |
| 401 | `UNAUTHORIZED` | ไม่มี API Key |
| 403 | `FORBIDDEN` | API Key ไม่ถูกต้อง |
| 404 | `NOT_FOUND` | ไม่พบไฟล์ |
| 413 | `FILE_TOO_LARGE` | ไฟล์มีขนาดใหญ่เกินไป |
| 429 | `TOO_MANY_REQUESTS` | ส่ง request มากเกินไป |
| 500 | `SERVER_ERROR` | เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์ |

---

## Security Features

### 1. API Key Authentication
ทุก endpoint ที่มีการเขียนข้อมูล (upload, delete) ต้องส่ง API Key ใน header `x-api-key`

### 2. Rate Limiting
- Upload: 100 requests / 15 นาที / IP
- Delete: 50 requests / 15 นาที / IP

### 3. File Validation
- ตรวจสอบ MIME type ของไฟล์
- จำกัดขนาดไฟล์ (default: 50MB)
- รองรับเฉพาะประเภทที่กำหนดใน `ALLOWED_MIMETYPES`

### 4. Path Sanitization
- ชื่อโฟลเดอร์จะถูก sanitize เพื่อป้องกัน path traversal
- ใช้ UUID เป็นชื่อไฟล์แทนชื่อเดิม

### 5. Security Headers
ใช้ Helmet.js เพิ่ม security headers เช่น:
- X-Content-Type-Options
- X-Frame-Options
- X-XSS-Protection

---

## Database Schema

```sql
CREATE TABLE fileupload (
  file_id VARCHAR(100) PRIMARY KEY,
  mimetype VARCHAR(100),
  originalname VARCHAR(255),
  url VARCHAR(500),
  truepath VARCHAR(500),
  size BIGINT,
  fromapp VARCHAR(50),
  citizen_id VARCHAR(50),
  datesave DATETIME DEFAULT CURRENT_TIMESTAMP,
  status_id INT DEFAULT 1
);
```

> Table จะถูกสร้างอัตโนมัติเมื่อเริ่มต้น server

---

## Integration Examples

### PHP
```php
<?php
$apiKey = 'your-api-key';
$url = 'http://localhost:3000/upload';

$file = new CURLFile('/path/to/file.jpg', 'image/jpeg', 'file.jpg');

$data = [
    'file' => $file,
    'fromapp' => 'php-app',
    'cizid' => 'user123'
];

$ch = curl_init();
curl_setopt($ch, CURLOPT_URL, $url);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'x-api-key: ' . $apiKey
]);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);

$response = curl_exec($ch);
curl_close($ch);

$result = json_decode($response, true);
print_r($result);
```

### Python
```python
import requests

api_key = 'your-api-key'
url = 'http://localhost:3000/upload'

files = {'file': open('image.jpg', 'rb')}
data = {'fromapp': 'python-app', 'cizid': 'user123'}
headers = {'x-api-key': api_key}

response = requests.post(url, files=files, data=data, headers=headers)
print(response.json())
```

### C# (.NET)
```csharp
using var client = new HttpClient();
using var content = new MultipartFormDataContent();

var fileContent = new ByteArrayContent(File.ReadAllBytes("image.jpg"));
fileContent.Headers.ContentType = MediaTypeHeaderValue.Parse("image/jpeg");
content.Add(fileContent, "file", "image.jpg");
content.Add(new StringContent("csharp-app"), "fromapp");
content.Add(new StringContent("user123"), "cizid");

client.DefaultRequestHeaders.Add("x-api-key", "your-api-key");

var response = await client.PostAsync("http://localhost:3000/upload", content);
var result = await response.Content.ReadAsStringAsync();
Console.WriteLine(result);
```


### React.js
นี่คือตัวอย่างการใช้งาน **Upload API** ร่วมกับ **React.js** โดยแบ่งเป็น 2 กรณีหลัก คือการอัพโหลดผ่าน `Multipart Form` (ไฟล์ปกติ) และการอัพโหลดแบบ `Base64`

---

## 1. การอัพโหลดไฟล์ผ่าน Multipart Form (แนะนำ)

วิธีนี้เหมาะสำหรับการอัพโหลดไฟล์ทั่วไปหรือไฟล์ภาพขนาดใหญ่ เพราะมีประสิทธิภาพสูงกว่า

```jsx
import React, { useState } from 'react';

const FileUpload = () => {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleUpload = async () => {
    if (!file) return alert('กรุณาเลือกไฟล์');

    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fromapp', 'my-react-app');
    formData.append('cizid', 'user-123');

    try {
      const res = await fetch('http://localhost:3000/upload', {
        method: 'POST',
        headers: {
          'x-api-key': 'your-api-key' // ระบุ API Key จาก .env ของคุณ
        },
        body: formData
      });

      const result = await res.json();
      setResponse(result);
    } catch (error) {
      console.error('Upload failed:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '20px', border: '1px solid #ccc' }}>
      <h3>Upload File (Multipart)</h3>
      <input type="file" onChange={handleFileChange} />
      <button onClick={handleUpload} disabled={loading}>
        {loading ? 'Uploading...' : 'Upload Now'}
      </button>

      {response && (
        <pre style={{ background: '#f4f4f4', marginTop: '10px' }}>
          {JSON.stringify(response, null, 2)}
        </pre>
      )}
    </div>
  );
};

export default FileUpload;

```

---

## 2. การอัพโหลดแบบ Base64 (สำหรับรูปภาพ)

วิธีนี้มักใช้เมื่อมีการจัดการรูปภาพก่อนส่ง เช่น การทำ Image Preview หรือการ Crop รูปภาพในฝั่ง Client

```jsx
import React, { useState } from 'react';

const Base64Upload = () => {
  const [loading, setLoading] = useState(false);

  const convertToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
    });
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    try {
      const base64String = await convertToBase64(file);

      const res = await fetch('http://localhost:3000/upload/image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'your-api-key'
        },
        body: JSON.stringify({
          base64image: base64String,
          fromapp: 'my-react-app',
          cizid: 'user-123'
        })
      });

      const result = await res.json();
      alert('Upload Success! URL: ' + result.data[0].url);
    } catch (error) {
      alert('Upload Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '20px', border: '1px solid #ccc', marginTop: '20px' }}>
      <h3>Upload Image (Base64)</h3>
      <input type="file" accept="image/*" onChange={handleImageChange} />
      {loading && <p>Processing...</p>}
    </div>
  );
};

export default Base64Upload;

```

---

## ข้อควรระวังสำหรับ React (CORS)

หากคุณรัน React บน `localhost:5173` (Vite) หรือ `3000` (CRA) และ API รันอยู่อีกพอร์ตหนึ่ง อย่าลืมเช็คสิ่งเหล่านี้:

1. **CORS Policy**: ตรวจสอบว่าฝั่ง Express API ได้อนุญาต Origin จากฝั่ง React แล้ว
2. **Environment Variables**: ในการใช้งานจริง ควรเก็บ `API_KEY` ไว้ในไฟล์ `.env` ของ React (เช่น `VITE_API_KEY`) และระวังเรื่องการเปิดเผย Key ในฝั่ง Client side
3. **Proxy**: หากเจอปัญหา CORS ในช่วงพัฒนา สามารถตั้งค่า `proxy` ใน `package.json` หรือ `vite.config.js` ได้

---

การใช้ **Axios** เป็นที่นิยมมากในโปรเจกต์ React เนื่องจากมีการจัดการ JSON ให้โดยอัตโนมัติและจัดการ Error ได้สะดวกกว่า `fetch` ต่อไปนี้เป็นตัวอย่างการใช้งานทั้งแบบ Single File และแบบที่ใช้กับรูปภาพ Base64 ครับ

---

## 1. การอัพโหลดไฟล์ (Multipart Form) ด้วย Axios

วิธีนี้ใช้ส่งไฟล์ที่เลือกจาก `<input type="file">` โดยตรง

```jsx
import React, { useState } from 'react';
import axios from 'axios';

const AxiosFileUpload = () => {
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(0);

  const handleUpload = async () => {
    if (!file) return alert('กรุณาเลือกไฟล์');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('fromapp', 'react-axios-app'); // ตามที่ API กำหนด
    formData.append('cizid', 'user-123');

    try {
      const response = await axios.post('http://localhost:3000/upload', formData, {
        headers: {
          'x-api-key': 'your-api-key', // ดึงค่าจาก .env ตามข้อกำหนดความปลอดภัย
          'Content-Type': 'multipart/form-data'
        },
        // แถม: Axios สามารถดู progress การอัพโหลดได้ง่าย
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setProgress(percentCompleted);
        }
      });

      console.log('Success:', response.data);
      alert('อัพโหลดสำเร็จ!');
    } catch (error) {
      console.error('Error:', error.response?.data || error.message);
    }
  };

  return (
    <div>
      <input type="file" onChange={(e) => setFile(e.target.files[0])} />
      <button onClick={handleUpload}>Upload with Axios</button>
      {progress > 0 && <p>Progress: {progress}%</p>}
    </div>
  );
};

```

---

## 2. การอัพโหลด Base64 Image ด้วย Axios

วิธีนี้ใช้ส่งข้อมูลในรูปแบบ JSON ตาม Endpoint `/upload/image`

```jsx
const handleBase64Upload = async (base64String) => {
  try {
    const response = await axios.post('http://localhost:3000/upload/image', {
      base64image: base64String,
      fromapp: 'react-app',
      cizid: 'user-456'
    }, {
      headers: {
        'x-api-key': 'your-api-key',
        'Content-Type': 'application/json'
      }
    });

    console.log('Uploaded URL:', response.data.data[0].url); // URL ไฟล์ที่อัพโหลดแล้ว
  } catch (error) {
    // Axios จะ throw error เมื่อเจอ HTTP status 4xx หรือ 5xx
    console.error('Upload Error:', error.response?.data?.message);
  }
};

```

---

## ข้อดีของการใช้ Axios กับ API ตัวนี้

* **Automatic Transformation**: Axios จะแปลง Object เป็น JSON ให้ทันทีเมื่อส่งข้อมูลไปที่ `/upload/image`
* **Error Handling**: คุณสามารถเข้าถึง Error code เช่น `INVALID_TYPE` หรือ `FILE_TOO_LARGE` ได้ผ่าน `error.response.data` อย่างง่ายดาย
* **Upload Progress**: มีฟีเจอร์ `onUploadProgress` ในตัว ซึ่งเหมาะมากหากผู้ใช้ต้องการอัพโหลดไฟล์ขนาดใหญ่ (สูงสุด 50MB ตามการตั้งค่า API)


### การลบไฟล์
สำหรับการลบไฟล์ผ่าน **Axios** ใน React คุณต้องส่ง `file_id` ไปกับ URL และส่งข้อมูลการยืนยันตัวตนผ่าน Headers ตามที่ API กำหนดไว้

### ตัวอย่างโค้ดการลบไฟล์ด้วย Axios

```jsx
import React from 'react';
import axios from 'axios';

const DeleteFile = () => {
  const handleDelete = async (fileId) => {
    // ยืนยันก่อนลบเพื่อความปลอดภัย
    if (!window.confirm(`คุณต้องการลบไฟล์ ${fileId} ใช่หรือไม่?`)) return;

    try {
      const response = await axios.delete(`http://localhost:3000/file/${fileId}`, {
        headers: {
          'x-api-key': 'your-api-key', // API Key สำหรับ authentication
          'fromapp': 'react-app',       // ชื่อแอพที่ต้องการระบุ
          'cizid': 'user-123'           // รหัสผู้ใช้ (ถ้ามี)
        }
      });

      if (response.data.success) {
        alert('ลบไฟล์สำเร็จ!');
        // คุณอาจจะทำการ refresh รายชื่อไฟล์ที่นี่
      }
    } catch (error) {
      console.error('Delete failed:', error.response?.data || error.message);
      
      // จัดการ Error ตาม HTTP Code ที่ API ส่งกลับมา
      if (error.response?.status === 404) {
        alert('ไม่พบไฟล์ที่ต้องการลบ');
      } else if (error.response?.status === 403) {
        alert('คุณไม่มีสิทธิ์ลบไฟล์นี้ (API Key ไม่ถูกต้อง)');
      } else {
        alert('เกิดข้อผิดพลาดในการลบไฟล์');
      }
    }
  };

  return (
    <div style={{ padding: '10px', border: '1px solid red' }}>
      <h4>Delete File Section</h4>
      <button 
        onClick={() => handleDelete('550e8400-e29b-41d4-a716-446655440000.jpg')}
        style={{ color: 'red' }}
      >
        Delete Example File
      </button>
    </div>
  );
};

```

---

### รายละเอียดสำคัญสำหรับการลบไฟล์

* **Method**: ต้องใช้ `DELETE` เท่านั้น
* **Headers**:
* `x-api-key`: จำเป็นต้องระบุเพื่อความปลอดภัย
* `fromapp`: จำเป็นต้องระบุชื่อแอพต้นทาง


* **Path Parameter**: ส่ง `file_id` ต่อท้าย URL (เช่น `/file/ชื่อไฟล์.jpg`)
* **Rate Limiting**: การลบไฟล์มีการจำกัดที่ 50 requests ต่อ 15 นาทีต่อ IP เพื่อป้องกันการโจมตี

### การจัดการ Error

หากการลบไม่สำเร็จ API จะส่ง HTTP Code มาให้คุณจัดการต่อ เช่น:

* **404 (NOT_FOUND)**: ไม่พบไฟล์ในระบบ
* **401/403 (UNAUTHORIZED/FORBIDDEN)**: ปัญหาเรื่อง API Key
* **429 (TOO_MANY_REQUESTS)**: ลบไฟล์บ่อยเกินไปในช่วงเวลาสั้นๆ



### ตัวอย่างโค้ดการลบไฟล์ด้วย Fetch API
นี่คือตัวอย่างการลบไฟล์โดยใช้ **Fetch API** ซึ่งเป็นฟังก์ชันมาตรฐานที่มีมาให้ใน Browser ครับ โดยจะอ้างอิงตามข้อกำหนดของ API ที่ระบุไว้
```javascript
const deleteFile = async (fileId) => {
  const url = `http://localhost:3000/file/${fileId}`; // ระบุ file_id ใน URL
  
  try {
    const response = await fetch(url, {
      method: 'DELETE', // ต้องใช้ Method DELETE
      headers: {
        'x-api-key': 'your-api-key', // จำเป็นต้องมี API Key
        'fromapp': 'academic',       // ระบุชื่อแอพต้นทาง
        'cizid': 'user123'           // ระบุรหัสผู้ใช้ (ถ้าต้องการ)
      }
    });

    const result = await response.json();

    if (response.ok) {
      console.log('Success:', result.message); // ลบสำเร็จ
      alert('ลบไฟล์เรียบร้อยแล้ว');
    } else {
      // จัดการกรณี Error เช่น 404 ไม่พบไฟล์ หรือ 403 Key ผิด
      console.error('Error Status:', response.status);
      alert(`ลบไม่สำเร็จ: ${result.message || result.error}`);
    }
  } catch (error) {
    console.error('Fetch error:', error);
    alert('ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้');
  }
};

// การใช้งาน
// deleteFile('550e8400-e29b-41d4-a716-446655440000.jpg');

```

---

### ข้อควรจำสำหรับการลบไฟล์ (Fetch vs Axios)

* **การจัดการ Response**: `fetch` จะไม่มองว่า HTTP Status 4xx หรือ 5xx เป็น Error (catch) ดังนั้นคุณต้องเช็ค `response.ok` หรือ `response.status` ด้วยตัวเอง
* **Headers**: ต่างจากการอัพโหลดไฟล์แบบ `Multipart` ที่ Browser จัดการ Header ให้เอง แต่สำหรับการลบไฟล์ คุณต้องระบุ `x-api-key` และ `fromapp` ใน Headers ให้ครบถ้วนตามที่ระบบต้องการ
* **Rate Limit**: พึงระวังว่าระบบจำกัดการลบไว้ที่ **50 requests ต่อ 15 นาที** ต่อหนึ่งหมายเลข IP



## License

ISC
