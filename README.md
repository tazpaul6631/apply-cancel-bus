# SRC VIP

App frontend offline-first (kho / POS / cân) — Vue 3, Capacitor 7, PrimeVue 4.

| | |
|---|---|
| App ID | `com.srcvip.app` |
| Platforms | Web, Android (`android/` đã có trong repo) |
| Node | 22+ |
| Data | SQLite trên disk (native) / sql.js + OPFS (web). **Không dùng Dexie / IndexedDB.** |

## Yêu cầu

- Node.js 22
- Android Studio + JDK 21 (khi build native)
- Chrome (Web Serial / Web NFC trên desktop)

## Cài đặt & chạy

```bash
npm install
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173).

| Script | Việc |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck + build `dist/` |
| `npm run cap:sync` | Build web + `npx cap sync` |
| `npm run cap:android` | Mở Android Studio |

Vite chọn API URL theo mode — sửa đúng file env, không sửa từng API:

| File | Lệnh | URL mặc định |
|---|---|---|
| `.env.development` | `npm run dev` | `http://localhost:3000/api` |
| `.env.production` | `npm run build` | `http://10.0.111.127:7283` |

Override máy local (gitignored): copy `.env.example` → `.env.local`.

`http.ts` lấy `settings.current.apiUrl` (default từ `VITE_API_URL`). URL cũng sửa được trong **Cài đặt** — giá trị đó lưu SQLite và ghi đè env cho đến khi đổi lại.

## Tính năng

- CRUD sản phẩm offline-first, queue `outbox`, đẩy API khi online
- Quét QR / barcode / NFC
- Cân điện tử qua USB Serial hoặc Bluetooth LE
- Chụp ảnh, quay video → file disk; SQLite chỉ lưu path
- Export Excel / CSV / PDF, backup JSON
- i18n: Tiếng Việt (mặc định), English, 繁體中文 (`zh-TW`)

## Lưu trữ

| Nơi | Nội dung |
|---|---|
| Native SQLite (`Library` / app data, không `Caches`) | Bảng nghiệp vụ, outbox, settings |
| Web OPFS `db/srcvip.db` | Cùng schema, không IndexedDB |
| `Directory.Data` / OPFS `media/` | Ảnh, video |
| `Documents/SRC VIP/` | Backup JSON (web: download) |
| Pinia | UI / online — không persist bảng hàng |

## Hardware

| Kênh | Ghi chú |
|---|---|
| USB Serial | Chrome desktop (`navigator.serial`). Android USB host cần plugin serial riêng |
| Bluetooth LE | UUID Service / Characteristic trong Cài đặt |
| Bluetooth Classic SPP | Cân cũ — Android plugin; **không có trên iOS** |
| NFC | Native plugin; Web NFC trên Chrome Android |
| Camera | Chụp + quay (MediaRecorder) |

## Đồng bộ API

Khi online, outbox gọi:

- `POST`
- `PUT`
- `DELETE`

CRUD vẫn chạy khi API chưa có; lệnh nằm outbox.

## i18n

Chọn ngôn ngữ trên thanh trên hoặc Cài đặt (lưu SQLite).

Fallback key thiếu: `zh-TW` → `vi` → `en`. Mặc định UI: `vi`.

## Android / CI

Thư mục `android/` đã có. Không chạy lại `npx cap add android`.

```bash
npm run build
npm run cap:sync
npm run cap:android
```

iOS: chỉ trên macOS — `npx cap add ios`.

Push `main` hoặc **Actions → src-vip-android** build APK + AAB.

Secrets:

| Secret | |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w 0 srcvip-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | |
| `ANDROID_KEY_ALIAS` | |
| `ANDROID_KEY_PASSWORD` | |

`versionCode` = số commit + `VERSION_CODE_BASE` (1). Artifact giữ 7 ngày.

## Quyền native

Camera, Microphone, NFC, Bluetooth, USB host, Internet, Network state.

iOS NFC cần entitlement Tag Reader + `NFCReaderUsageDescription`.