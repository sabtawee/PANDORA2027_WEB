# Deploy บน aaPanel

แนะนำให้ **build บนเซิร์ฟเวอร์** (ไม่ build บน Windows แล้วอัปโหลด) เพราะ `sharp` (next/image) กับ binary อื่นๆ
ใน `node_modules` เป็นของ Windows จะรันบน Linux ไม่ได้

## 1. ติดตั้งใน aaPanel (App Store)

- **Node.js version manager** → ติดตั้ง Node **22** (โปรเจกต์ต้องการ `>=22`)
- **PM2 Manager** (หรือใช้ Website → Node Project ก็ได้)
- **MySQL/MariaDB** → สร้าง database `pandora_web` + user (แยกจาก DB เกม rAthena)
- **Nginx**

## 2. เอาโค้ดขึ้นเซิร์ฟเวอร์

```bash
cd /www/wwwroot
git clone <repo-url> pandora && cd pandora
# หรืออัปโหลด source เป็น zip (ไม่ต้องเอา node_modules, .next, apps/web/src/generated ขึ้นไป)
```

## 3. ตั้งค่า `.env`

```bash
cp apps/web/.env.example apps/web/.env
nano apps/web/.env
```

ค่าที่ต้องเปลี่ยนสำหรับ production:

| ตัวแปร | ค่า |
|---|---|
| `DATABASE_URL` | `mysql://USER:PASS@127.0.0.1:3306/pandora_web` |
| `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com` (ต้องตั้งก่อน build — ค่า `NEXT_PUBLIC_*` ฝังตอน build) |
| `AUTH_SECRET` | `npx auth secret` |
| `AUTH_TRUST_HOST` | `true` (อยู่หลัง nginx) |
| Google / Discord OAuth | เพิ่ม Redirect URI `https://your-domain.com/api/auth/callback/google` และ `/discord` ในคอนโซลของแต่ละเจ้า |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | คีย์จริง (ไม่ใช่ test key) |
| `UPLOAD_DIR` | `/www/wwwroot/pandora-data/uploads` |
| `PRIVATE_UPLOAD_DIR` | `/www/wwwroot/pandora-data/uploads-private` |
| `SYNC_SECRET`, `SYNC_AGENT_PUBLIC_KEY`, `SYNC_IP_ALLOWLIST` | ค่าเดียวกับฝั่ง sync-agent / IP ของเครื่องเกม |

ตั้ง `UPLOAD_DIR` / `PRIVATE_UPLOAD_DIR` ไว้นอกโฟลเดอร์โค้ด เพื่อให้รูปที่อัปโหลดและสลิปไม่หายตอน redeploy

```bash
mkdir -p /www/wwwroot/pandora-data/uploads /www/wwwroot/pandora-data/uploads-private
```

## 4. ติดตั้ง + migrate + build

```bash
cd /www/wwwroot/pandora
npm ci                    # postinstall รัน prisma generate ให้
npm run db:deploy -w web  # apply migrations (ห้ามใช้ db:migrate บน production)
npm run db:seed           # ครั้งแรกเท่านั้น
npm run admin:create -w web   # สร้างบัญชี staff คนแรก
npm run build
```

> หน้า `/th`, `/leaderboard` ถูก prerender ตอน build จึงต้องต่อ DB ได้ระหว่าง build

## 5. รันด้วย PM2

```bash
npm i -g pm2   # ถ้ายังไม่มี
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup
```

หรือใน aaPanel → **Website → Node Project → Add**:
- Project dir: `/www/wwwroot/pandora/apps/web`
- Run command: `node ../../node_modules/next/dist/bin/next start -p 3000`
- Port: `3000`, Node: v22, ผูกโดเมนในหน้าเดียวกัน

## 6. Nginx reverse proxy + SSL

aaPanel → Website → Add site (โดเมน) → **Reverse proxy** → Target `http://127.0.0.1:3000`
แล้วเปิด **SSL → Let's Encrypt** + Force HTTPS

ตรวจในไฟล์ config ของเว็บว่ามี:

```nginx
client_max_body_size 5m;   # อัปโหลดรูป admin สูงสุด 2MB + overhead

location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

`X-Forwarded-For` / `X-Real-IP` จำเป็น — ระบบ anti-fraud, audit log และ `SYNC_IP_ALLOWLIST` อ่าน IP จาก header เหล่านี้
(ถ้าใช้ Cloudflare proxy จะใช้ `CF-Connecting-IP` ให้อัตโนมัติ)

## 7. อัปเดตเวอร์ชันใหม่

```bash
cd /www/wwwroot/pandora
git pull
npm ci
npm run db:deploy -w web
npm run build
pm2 reload ecosystem.config.cjs
```

## Sync agent (รันพร้อมเว็บบนเครื่องเดียวกัน)

`pm2 start ecosystem.config.cjs` จะรันทั้ง `pandora-web` และ `pandora-sync-agent` พร้อมกัน
(ใช้ได้เมื่อเครื่อง aaPanel เข้าถึง DB rAthena ได้ — ปกติคือเกมกับเว็บอยู่เครื่องเดียวกัน)

```bash
cp apps/sync-agent/.env.example apps/sync-agent/.env
npm run keygen -w sync-agent   # private key → apps/sync-agent/.env, public key → apps/web/.env
nano apps/sync-agent/.env
```

- `WEB_URL="http://127.0.0.1:3000"` — คุยกับเว็บตรงๆ ไม่ผ่าน nginx
- `SYNC_SECRET` — ค่าเดียวกับใน `apps/web/.env`
- `GAME_DATABASE_URL` — DB ของ rAthena
- ใน `apps/web/.env` ให้ **เว้น `SYNC_IP_ALLOWLIST` ว่าง** — การเรียกตรงไป 127.0.0.1 ไม่มี header IP
  ถ้าตั้งไว้จะโดน 403 (ความปลอดภัยยังมี HMAC จาก `SYNC_SECRET` อยู่)

คำสั่งที่ใช้บ่อย:

```bash
pm2 status
pm2 logs pandora-sync-agent
pm2 reload ecosystem.config.cjs          # หลังอัปเดตโค้ด (แทน pm2 reload pandora-web)
pm2 start ecosystem.config.cjs --only pandora-web   # ถ้าเกมอยู่คนละเครื่อง
```

ถ้าเกมอยู่คนละเครื่อง ให้รัน sync-agent บนเครื่องเกมแทน (`npm ci && npm run start -w sync-agent`)
โดยตั้ง `WEB_URL=https://your-domain.com` และใส่ IP เครื่องเกมใน `SYNC_IP_ALLOWLIST`
