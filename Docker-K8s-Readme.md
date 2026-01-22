# Docker & Kubernetes Deployment Guide

คู่มือการ Deploy Upload API ด้วย Docker และ Kubernetes พร้อม mount storage เข้ากับ Synology NAS

## สารบัญ

- [Prerequisites](#prerequisites)
- [โครงสร้างไฟล์](#โครงสร้างไฟล์)
- [ตั้งค่า External Database](#ตั้งค่า-external-database)
- [ตั้งค่า Synology NAS](#ตั้งค่า-synology-nas)
- [Docker Compose](#docker-compose)
- [Kubernetes](#kubernetes)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Software ที่ต้องมี
- Docker >= 20.10
- Docker Compose >= 2.0
- kubectl >= 1.25 (สำหรับ K8s)
- Kubernetes Cluster >= 1.25 (สำหรับ K8s)

### External Services
- **MySQL Server** >= 8.0 (ภายนอก - ไม่ได้รันใน container)
- **Synology NAS** - DSM 7.0 ขึ้นไป พร้อม NFS service

---

## โครงสร้างไฟล์

```
.
├── Dockerfile              # Docker image build
├── docker-compose.yml      # Docker Compose config
├── .dockerignore           # Files to exclude from build
├── .env.example            # Environment variables template
├── .env                    # Environment variables (create from .env.example)
└── k8s/                    # Kubernetes manifests
    ├── namespace.yaml
    ├── secret.yaml
    ├── configmap.yaml
    ├── pv-synology.yaml    # NFS PersistentVolume for Synology
    ├── deployment.yaml
    ├── ingress.yaml
    ├── hpa.yaml
    └── kustomization.yaml
```

---

## ตั้งค่า External Database

### 1. สร้าง Database และ User

เข้า MySQL server แล้วรันคำสั่ง:

```sql
-- สร้าง database
CREATE DATABASE uploadacademic CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- สร้าง user สำหรับ API
CREATE USER 'uploadapi'@'%' IDENTIFIED BY 'your_secure_password';

-- ให้สิทธิ์
GRANT ALL PRIVILEGES ON uploadacademic.* TO 'uploadapi'@'%';
FLUSH PRIVILEGES;
```

### 2. ตรวจสอบการเชื่อมต่อ

```bash
# ทดสอบเชื่อมต่อจาก Docker host หรือ K8s node
mysql -h 192.168.1.100 -u uploadapi -p uploadacademic
```

### 3. อนุญาต Remote Connection

ตรวจสอบว่า MySQL bind address อนุญาตการเชื่อมต่อจากภายนอก:

```ini
# /etc/mysql/mysql.conf.d/mysqld.cnf
bind-address = 0.0.0.0
```

และเปิด firewall port 3306

---

## ตั้งค่า Synology NAS

### 1. เปิดใช้งาน NFS Service

1. เข้า **Control Panel** > **File Services** > **NFS**
2. ✅ Enable NFS service
3. เลือก Maximum NFS protocol: **NFSv4.1**

### 2. สร้าง Shared Folder

1. เข้า **Control Panel** > **Shared Folder**
2. คลิก **Create** > **Create Shared Folder**
3. ตั้งชื่อ: `docker` หรือตามต้องการ
4. สร้าง subfolder: `uploadapi/uploads`

### 3. ตั้งค่า NFS Permissions

1. คลิกขวาที่ shared folder > **Edit**
2. ไปที่ tab **NFS Permissions**
3. คลิก **Create**
4. กรอกข้อมูล:
   - **Hostname or IP**: `192.168.1.0/24` (subnet ของ Docker host/K8s nodes)
   - **Privilege**: Read/Write
   - **Squash**: Map all users to admin
   - **Security**: sys
   - ✅ Enable asynchronous
   - ✅ Allow connections from non-privileged ports
   - ✅ Allow users to access mounted subfolders

### 4. ตรวจสอบ NFS Mount Path

Path ที่ใช้ mount จะเป็น: `/volume1/docker/uploadapi/uploads`

ทดสอบจาก Linux host:
```bash
# ติดตั้ง NFS client
sudo apt install nfs-common  # Ubuntu/Debian
sudo yum install nfs-utils   # CentOS/RHEL

# ทดสอบ mount
sudo mount -t nfs 192.168.1.100:/volume1/docker/uploadapi/uploads /mnt/test
ls /mnt/test
sudo umount /mnt/test
```

---

## Docker Compose

### 1. เตรียม Environment

```bash
# Copy template
cp .env.example .env

# แก้ไขค่าต่างๆ
nano .env
```

แก้ไขค่าสำคัญใน `.env`:
```env
# External Database
DB_HOST=192.168.1.100
DB_PORT=3306
DB_NAME=uploadacademic
DB_USER=uploadapi
DB_PASSWORD=your_secure_password

# API Configuration
API_KEYS=your-api-key-1,your-api-key-2
API_DOMAIN=https://upload.yourdomain.com
```

### 2. แก้ไข Synology NAS Settings

แก้ไขใน `docker-compose.yml` ส่วน volume:

```yaml
volumes:
  synology-uploads:
    driver: local
    driver_opts:
      type: nfs
      o: addr=192.168.1.100,nolock,soft,rw  # แก้ IP ของ NAS
      device: ":/volume1/docker/uploadapi/uploads"  # แก้ path
```

### 3. รัน Docker Compose

```bash
# Build และ start
docker-compose up -d

# ดู logs
docker-compose logs -f

# ดู status
docker-compose ps

# หยุด services
docker-compose down
```

### 4. ทดสอบ API

```bash
# Health check
curl http://localhost:8011/

# Upload file (ต้องใส่ API key)
curl -X POST http://localhost:8011/upload \
  -H "x-api-key: your-api-key" \
  -F "file=@test.jpg" \
  -F "fromapp=myapp" \
  -F "cizid=user123"
```

---

## Kubernetes

### 1. Build และ Push Docker Image

```bash
# Build image
docker build -t your-registry.com/uploadapi:v1.0.0 .

# Push to registry
docker push your-registry.com/uploadapi:v1.0.0
```

### 2. แก้ไข Configuration

#### k8s/secret.yaml
```yaml
stringData:
  db-password: "your_secure_password"
  api-keys: "your-api-key-1,your-api-key-2"
```

#### k8s/configmap.yaml
```yaml
data:
  DB_HOST: "192.168.1.100"  # External MySQL server IP
  DB_PORT: "3306"
  DB_NAME: "uploadacademic"
  DB_USER: "uploadapi"
  API_DOMAIN: "https://upload.yourdomain.com"
```

#### k8s/pv-synology.yaml
```yaml
spec:
  nfs:
    server: 192.168.1.100  # แก้ IP ของ Synology NAS
    path: /volume1/docker/uploadapi/uploads  # แก้ path
```

#### k8s/ingress.yaml
```yaml
spec:
  rules:
    - host: upload.yourdomain.com  # แก้ domain
```

#### k8s/deployment.yaml (ถ้าใช้ private registry)
```yaml
spec:
  template:
    spec:
      containers:
        - name: uploadapi
          image: your-registry.com/uploadapi:v1.0.0  # แก้ image
```

### 3. Deploy ด้วย Kustomize

```bash
# ดู preview ก่อน deploy
kubectl kustomize k8s/

# Deploy ทั้งหมด
kubectl apply -k k8s/

# หรือ deploy ทีละไฟล์
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/pv-synology.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/hpa.yaml
```

### 4. ตรวจสอบ Status

```bash
# ดู pods
kubectl get pods -n uploadapi

# ดู services
kubectl get svc -n uploadapi

# ดู PV/PVC
kubectl get pv,pvc -n uploadapi

# ดู logs
kubectl logs -f deployment/uploadapi -n uploadapi

# ดู events
kubectl get events -n uploadapi --sort-by='.lastTimestamp'
```

### 5. ลบ Resources

```bash
# ลบทั้งหมด
kubectl delete -k k8s/

# หรือลบ namespace (จะลบทุกอย่างใน namespace)
kubectl delete namespace uploadapi
```

---

## Troubleshooting

### Docker Compose

#### NFS Mount ไม่ได้
```bash
# ตรวจสอบ NFS service บน NAS
showmount -e 192.168.1.100

# ตรวจสอบ firewall
sudo ufw allow from 192.168.1.100

# ลอง mount manual
sudo mount -t nfs -o nolock,soft,rw 192.168.1.100:/volume1/docker/uploadapi/uploads /mnt/test
```

#### Database Connection Error
```bash
# ตรวจสอบการเชื่อมต่อ MySQL
mysql -h 192.168.1.100 -u uploadapi -p uploadacademic

# ตรวจสอบ firewall บน MySQL server
sudo ufw allow 3306

# ดู logs ของ container
docker-compose logs api
```

### Kubernetes

#### Pod ไม่ Start
```bash
# ดู pod status
kubectl describe pod <pod-name> -n uploadapi

# ดู logs
kubectl logs <pod-name> -n uploadapi --previous
```

#### PVC Pending
```bash
# ตรวจสอบ PV
kubectl describe pv uploadapi-nfs-pv

# ตรวจสอบ PVC
kubectl describe pvc uploadapi-uploads-pvc -n uploadapi

# ตรวจสอบว่า NFS mount ได้จาก node
# SSH เข้า node แล้วลอง mount
sudo mount -t nfs 192.168.1.100:/volume1/docker/uploadapi/uploads /mnt/test
```

#### Database Connection Error (K8s)
```bash
# ตรวจสอบว่า pod เข้าถึง external database ได้
kubectl exec -it <pod-name> -n uploadapi -- sh
nc -zv 192.168.1.100 3306
```

#### Ingress ไม่ทำงาน
```bash
# ตรวจสอบ ingress controller
kubectl get pods -n ingress-nginx

# ตรวจสอบ ingress
kubectl describe ingress uploadapi-ingress -n uploadapi
```

---

## Security Notes

1. **เปลี่ยน default passwords** - อย่าใช้ password ใน example
2. **สร้าง API keys ที่ปลอดภัย** - ใช้ random string ยาวๆ
3. **จำกัด NFS access** - ตั้ง IP range ให้แคบที่สุด
4. **จำกัด MySQL access** - อนุญาตเฉพาะ IP ที่จำเป็น
5. **ใช้ TLS** - เปิด HTTPS สำหรับ production
6. **Network Policy** - จำกัด traffic ระหว่าง pods (K8s)

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Port ที่ API listen | `8011` |
| `NODE_ENV` | Environment mode | `production` |
| `DB_HOST` | External MySQL host IP | - |
| `DB_PORT` | MySQL port | `3306` |
| `DB_NAME` | Database name | `uploadacademic` |
| `DB_USER` | Database user | `uploadapi` |
| `DB_PASSWORD` | Database password | - |
| `API_KEYS` | Comma-separated API keys | - |
| `API_DOMAIN` | Public URL สำหรับ download | - |
| `MAX_FILE_SIZE_MB` | Max upload size (MB) | `50` |
| `ALLOWED_MIMETYPES` | Allowed MIME types | `image/jpeg,image/png,application/pdf` |
