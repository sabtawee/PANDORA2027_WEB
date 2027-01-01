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
| `AUTH_URL` | `https://your-domain.com` — ถ้าไม่ตั้ง URL callback ของ login อาจกลายเป็น `localhost:3000` |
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

## 6.4 ไฟล์แพตช์เกม (Pandora Patcher)

ผู้เล่นโหลดแพตช์จาก `https://<โดเมน>/patch/` ซึ่ง nginx ส่งจากโฟลเดอร์ `/www/wwwroot/pandora-patch` ตรงๆ ไม่ผ่านเว็บ
ใส่ในไฟล์ config ของเว็บ (aaPanel → Website → Config) เหนือบรรทัด `location` อื่นๆ แล้วกด Save:

```nginx
location ^~ /patch/ {
    alias /www/wwwroot/pandora-patch/;
    default_type application/octet-stream;
    autoindex off;
}
location = /patch/latest.txt {
    alias /www/wwwroot/pandora-patch/latest.txt;
    default_type text/plain;
    add_header Cache-Control "no-store";
}
```

ออกแพตช์จากเครื่อง dev ด้วย `client_patch/client_20261216/tools/patch.js` ใน repo ของเซิร์ฟเวอร์ (`make` แล้ว `upload`)
ข่าวในหน้าต่าง Patcher มาจาก `/api/patcher/news` (3 ข่าวล่าสุดที่เผยแพร่แล้ว)

## 6.5 ข้อมูลไอเทม + มอนสเตอร์ + รูป (หน้า "ดูไอเทม" ของตัวละคร และ /database)

ชื่อ คำอธิบาย รูปไอเทม และฐานข้อมูลมอนสเตอร์ (ค่าสถานะ, % ดรอปตามเรทเซิร์ฟ, แมพที่เกิด, รูป sprite)
สร้างจากไฟล์เซิร์ฟเวอร์ rAthena + client RO ด้วยสคริปต์ ไม่ได้อยู่ใน git
ให้รันบนเครื่องที่มีทั้งสองโฟลเดอร์ (เช่นเครื่อง dev):

```bash
npm run items:build -w web -- --server D:/Github/PANDORA2027_RA --client D:/RO/RO-FREE-2026-12-16/RO-FREE-2026-12-16/Client --out ./item-assets
npm run mobs:build -w web -- --server D:/Github/PANDORA2027_RA --client D:/RO/Game_20261112 --out ./item-assets
```

ทั้งสองสคริปต์อ่านโหมด pre-renewal / renewal จาก `src/config/renewal.hpp` ของเซิร์ฟเอง
(บังคับได้ด้วย `--prerenewal` หรือ `--renewal`) และ `mobs:build` คำนวณ % ดรอปจาก `conf/battle_athena.conf` + `conf/import/battle_conf.txt`
— แก้เรทดรอปหรือสคริปต์เกิดมอนเมื่อไหร่ให้รัน `mobs:build` ใหม่ (หน้าแผนที่โลก `/database/world` ใช้ข้อมูลชุดเดียวกัน
โดยตำแหน่งช่องแมพอยู่ใน `apps/web/src/modules/database/world-layout.ts`)

ได้โฟลเดอร์ `apps/web/item-assets` (`items/`, `icon/`, `collection/`, `mobs/`, `mob/`, `map/`) → zip แล้วอัปโหลดไปไว้ที่
`/www/wwwroot/pandora-data/item-assets` และตั้งใน `apps/web/.env`:

```
ITEM_ASSET_DIR=/www/wwwroot/pandora-data/item-assets
```

รันใหม่และอัปโหลดทับทุกครั้งที่เพิ่มไอเทม custom หรือแพตช์ client — เว็บจะโหลดข้อมูลใหม่เองภายใน 1 นาที ไม่ต้อง restart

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

## แก้ Item DB จากหน้าแอดมิน (`/admin/item-db`)

rAthena ตั้ง `use_sql_db: no` ไว้ item_db จึงเป็นไฟล์ YAML บนเครื่องเกม เว็บไม่แตะไฟล์เอง
แต่ทำงานแบบนี้:

1. **ดึง item_db** → sync agent อ่าน `db/item_db.yml` และไฟล์ที่ import ต่อกันมา แล้วอัปโหลดขึ้นเว็บ (ใช้แสดงค่าเดิม)
2. แอดมินแก้ไอเทม → บันทึกเป็น **draft** (เก็บเฉพาะค่าที่ต่างจากเซิร์ฟเวอร์)
3. **Publish** → agent เขียน `db/import/item_db_web.yml` ใหม่ทั้งไฟล์ (มี backup 10 ชุดล่าสุดใน
   `db/import/.item_db_web_backup/`) แล้วให้ NPC `web_reload` สั่ง `@reloaditemdb`

ตั้งค่าครั้งแรก:

- `apps/sync-agent/.env`:
  - `RATHENA_DIR=/path/to/rathena` — โฟลเดอร์ rAthena บนเครื่องที่ agent รัน
  - `RATHENA_MODE=renewal` (หรือ `prerenewal` ถ้าคอมไพล์ด้วย `PRERE`)
- ฝั่ง rAthena (มีใน repo PANDORA2027_RA แล้ว):
  - `db/import/item_db.yml` ต้องมี `Footer.Imports` → `db/import/item_db_web.yml` (agent จะไม่ยอมเขียนถ้าไม่มี)
  - `npc/pandora/addon/systems/web_reload.txt` โหลดใน `npc/pandora/scripts_pandora.conf` — สร้างตาราง `web_reload_request` เอง
    และเช็คคำขอทุก 10 วิ (ใช้ SQL connection ของ map-server = DB เกม)
  - `item_db_web.yml` อยู่ใน `.gitignore` — agent สร้างไฟล์เปล่าให้ตอนเริ่มทำงาน
- user ที่รัน agent ต้องเขียนไฟล์ใน `db/import/` ได้

สิทธิ์: Admin แก้ค่าทั่วไปและ publish ได้ · Script/EquipScript/UnEquipScript และ "ย้อนกลับ" ทำได้เฉพาะ Super Admin
· ทุกการแก้บันทึกใน Audit Log

ข้อควรรู้: ชื่อ คำอธิบาย และรูปที่ผู้เล่นเห็นมาจาก client (itemInfo/GRF) — แก้จากเว็บไม่เปลี่ยน ·
ไอเทม ID ใหม่ต้อง patch client ด้วย · Script ที่ผิด rAthena จะแจ้งใน log ของ map-server ตอน reload

## สมุดสะสมไอเท็ม (`/admin/item-collection`)

แก้เป็น draft → **ส่งเข้าเกม** → agent เขียนตาราง `itemcol_*` ใน DB เกมและก๊อปรูปไอเท็ม → map-server โหลดเอง ไม่ต้องรีสตาร์ต

ตั้งค่าครั้งแรก:

- เว็บ: `npm run db:deploy -w web` แล้ว build ใหม่ (มีชุดตัวอย่าง 3 ชุด ปิดไว้)
- เกม: ใช้ได้กับ repo PANDORA2027_RA เท่านั้น รัน `sql-files/pandora/item_collection.sql` ใน DB เกม
- `apps/sync-agent/.env`: `RATHENA_DIR` และ DB เกมต้องชี้ไปที่ RA แล้วรีสตาร์ต agent
- user ที่รัน agent ต้องเขียนไฟล์ใน `web_ui/cardcol/item/` ได้
- กด "ดึง item_db" ก่อน 1 ครั้ง ช่องค้นหาไอเท็มใช้รายการนั้น

สิทธิ์: Admin ขึ้นไป · ทุกการแก้และการส่งบันทึกใน Audit Log

## มอนตามแมพ (`/admin/mob-spawn`)

แก้แล้วบันทึก → คัดลอกสคริปต์ → วางทับ `npc/pandora/web_spawn.txt` ใน server → `@reloadscript` → กด "วางในเกมแล้ว"
หน้า `/database` แสดงค่าใหม่ภายใน 10 วินาทีหลังกดยืนยัน ไม่ผ่าน sync agent

ตั้งค่าครั้งแรก:

- เว็บ: `npm run db:deploy -w web` แล้ว build ใหม่
- เกม: ใช้ได้กับ repo PANDORA2027_RA เท่านั้น ใช้ map-server ที่มีคำสั่ง `webspawn`
- ค่าเดิมมาจาก `item-assets/mobs` ถ้าไฟล์ NPC เปลี่ยนต้องรัน `mobs:build` ใหม่

สิทธิ์: Admin ขึ้นไป · ทุกการแก้และการยืนยันบันทึกใน Audit Log
