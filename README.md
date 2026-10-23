# SRC VIP

App đăng ký / hủy đi xe đưa rước và ký thỏa thuận khấu trừ chi phí. Vue 3, Capacitor 7, PrimeVue 4.

| | |
|---|---|
| App ID | `com.srcvip.app` |
| Platforms | Web, Android (`android/` đã có trong repo) |
| Node | 22+ |
| Màn hình | `/signature` — một luồng: chọn thao tác → định danh → thỏa thuận + chữ ký |

## Yêu cầu

- Node.js 22
- Android Studio + JDK 21 (khi build native)
- Chrome (Web NFC trên desktop nếu thử NFC)

## Cài đặt & chạy

Hai luồng **tách nhau**. `npm run dev` không đưa code vào APK; `cap:sync` không phải server treo song song với Vite.

**Web (Chrome trên PC)** — giữ terminal chạy:

```bash
npm install
npm run dev
```

Mở [https://localhost:5173](https://localhost:5173) (HTTPS tự ký — lần đầu Chrome: Advanced → Proceed). Sửa Vue/TS là HMR ngay.

### Share LAN (máy cùng mạng)

Vite bind `0.0.0.0` + HTTPS (`@vitejs/plugin-basic-ssl`). Terminal in URL **Network**, ví dụ `https://10.0.149.28:5173`.

1. Máy host: `npm run dev`
2. Máy khác (cùng Wi‑Fi/LAN): mở URL Network đó trên **Chrome/Edge desktop**
3. Chấp nhận cert tự ký lần đầu
4. Windows Firewall: cho phép inbound TCP **5173** (dev) / **4173** (preview)

**Giống web production trên LAN** (build tĩnh, không HMR):

```bash
npm run build
npm run preview:lan
```

Máy khác mở `https://IP:4173`.

**App trên máy (tablet / phone)** — lệnh xong là thoát, không hot-reload:

```bash
npm run cap:sync
npm run cap:android
```

Rồi Run APK trong Android Studio. `cap:sync` đã gồm `npm run build` (copy `dist/` vào `android/`). Mỗi lần muốn thấy code mới trên máy: sync lại rồi Run lại.

| Script | Việc |
|---|---|
| `npm run dev` | Vite HTTPS `https://localhost:5173` (+ LAN Network URL) |
| `npm run build` | Typecheck + `dist/` (deploy web hoặc dùng cho sync) |
| `npm run preview` | Serve `dist/` local |
| `npm run preview:lan` | Serve `dist/` HTTPS, mở LAN (`--host`) |
| `npm run cap:sync` | Build + `npx cap sync` |
| `npm run cap:android` | Mở Android Studio |

## API

Host API nằm ở `src/config/api-base.ts` (`API_BASE_URL`, hiện `http://10.0.111.118:7253`). File `.env*` có `VITE_API_URL` nhưng **code không đọc** biến đó.

| Môi trường | Cách gọi |
|---|---|
| `npm run dev` / `preview` | Proxy Vite `/sbr` → `API_BASE_URL` |
| Native (`cap:sync`) | Gọi thẳng `API_BASE_URL` |

API hiện tại là **HTTP**. Capacitor dùng `androidScheme: 'http'` và `cleartext: true` để WebView gọi được `http://…`. Khi API đã HTTPS, đổi `API_BASE_URL` sang `https://…` **và** `androidScheme: 'https'` rồi `cap:sync` lại.

Backend CORS (có credentials thì không dùng `*`) cần cho:

- `https://localhost:5173` — Vite
- `http://localhost` — APK (`androidScheme: 'http'`)
- domain web production khi deploy `dist/`
- IP LAN Vite nếu mở từ máy khác (`https://10.x.x.x:5173`)

Không set `server.url` (live-reload) trong bản release — APK đọc file trong `dist/`, origin vẫn `http://localhost`.

Endpoint (`/sbr`):

- `GET EmployeeRegistrationRoute/GetEmployee?code=`
- `GET EmployeeRegistrationRoute/GetEmployeeForCancellation?code=`
- `GET Agreement/GetByCode?agreementCode=` (`TT` đăng ký, `HUY` hủy)
- `POST EmployeeRegistrationRoute/CreateSignature` (FormData: `employeeId`, `startUseDate`, `file` chữ ký)
- `POST EmployeeRegistrationRoute/Cancel` (FormData: `employeeId`, `cancelDate`, `cancelReason`, `file` chữ ký)

## Tính năng

Ba bước trên một màn:

1. **Thao tác** — Đăng ký đi xe hoặc Hủy đăng ký
2. **Định danh** — barcode (ML Kit, chỉ native), NFC, nhập mã nhân viên (tối đa 9 ký tự A–Z/0–9), hoặc CCCD 12 số
3. **Thỏa thuận** — nội dung HTML từ API, chữ ký tay. Hủy: ngày hủy từ `max(ngày bắt đầu đi xe, hôm nay)`, lý do bắt buộc

Một số lỗi định danh (chưa đăng ký, chưa có biển số, chờ duyệt, đã đăng ký) hiện toast rồi quay về bước chọn thao tác.

Icon app / splash: `public/logo-icon.jpg` (generate native bằng `@capacitor/assets`). Animation NFC: Lottie `src/assets/lottie/nfc-tap.json`.

## i18n

Chọn ngôn ngữ trên thanh trên (`LocaleSelect`). Lưu `localStorage` key `src-vip-locale`.

- `vi` (mặc định), `en`, `zh-TW`
- Fallback key thiếu: `vi` → `en`

## Android / CI

Thư mục `android/` đã có. Không chạy lại `npx cap add android`.

**Production không phải chỉ 3 lệnh này.** Chúng build APK; web deploy `dist/` là bước riêng.

| Kênh | Lệnh | Ghi chú |
|---|---|---|
| Web production | `npm run build` → copy `dist/` lên IIS/nginx | CORS cho **domain web** |
| App production | `npm run cap:sync` rồi build APK/AAB (Studio hoặc CI) | Bake `API_BASE_URL` từ `src/config/api-base.ts`. Không có live-reload |

```bash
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

Camera (quét barcode), NFC, Internet, Network state.

iOS NFC cần entitlement Tag Reader + `NFCReaderUsageDescription`.
