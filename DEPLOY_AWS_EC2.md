# OneVault — GitHub & AWS EC2 Docker Deployment Guide

## 1. Push Project to GitHub (`ONEVAULT`)

> `.gitignore` automatically excludes `backend/.env`, `node_modules`, `dist`, and Android build artifacts so your secrets are never pushed.

```powershell
git push -u origin main
```

---

## 2. Launch AWS EC2 Instance

1. Open **AWS Console → EC2 → Launch Instance**.
2. **AMI:** Ubuntu Server 24.04 LTS (64-bit x86).
3. **Instance Type:** `t3.small` (2 GB RAM recommended for MySQL + Python + Nginx; `t3.micro` works if you add 2 GB swap).
4. **Security Group Inbound Rules:**
   - `SSH (22)` → Your IP
   - `HTTP (80)` → `0.0.0.0/0`
   - `HTTPS (443)` → `0.0.0.0/0` *(needed for Fingerprint / WebAuthn over a domain)*

---

## 3. Install Docker & Docker Compose on EC2

SSH into your EC2 instance and run:

```bash
sudo apt-get update && sudo apt-get install -y git ca-certificates curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version
docker compose version
```

*(Optional for `t3.micro` 1 GB RAM — add 2 GB swap):*

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## 4. Clone Repo & Start OneVault with Docker

```bash
git clone https://github.com/poolasimhadri0-create/ONEVAULT.git
cd ONEVAULT

cp .env.docker.example .env
nano .env
```

In `.env`, fill in:
- `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `JWT_SECRET`
- `CORS_ORIGINS=http://<YOUR_EC2_PUBLIC_IP>`
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`
- `SMTP_USER`, `SMTP_APP_PASSWORD`

Start all containers (`mysql`, `backend`, `frontend` Nginx on port 80):

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```

Open **`http://<YOUR_EC2_PUBLIC_IP>`** in your browser!

---

## 5. Enable HTTPS (Optional, Recommended for Biometric/Fingerprint)

WebAuthn fingerprint login requires `localhost` or `HTTPS`. Once you point a domain (e.g., `vault.yourdomain.com`) to your EC2 IP:

```bash
sudo apt-get install -y certbot
# Stop frontend temporarily or configure Caddy/Nginx SSL on port 443
```
