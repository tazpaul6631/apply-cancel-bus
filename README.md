# SRC VIP

App đăng ký / hủy đi xe đưa rước và ký thỏa thuận khấu trừ chi phí. Vue 3, Capacitor 7, PrimeVue 4.

## Yêu cầu

- Node.js 22
- Android Studio + JDK 21 (khi build native)
- Chrome (Web NFC trên desktop nếu thử NFC)

**Web (Chrome trên PC)** — giữ terminal chạy:

```bash
npm install
npm run dev
```

**Giống web production trên LAN** (build tĩnh, không HMR):

```bash
npm run build
npm run preview:lan
```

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

Push `main` hoặc `app-apply-cancel-bus`, hoặc **Actions → src-vip-android** (chọn nhánh) để build APK + AAB.

## Quyền native

Camera (quét barcode), NFC, Internet, Network state.

iOS NFC cần entitlement Tag Reader + `NFCReaderUsageDescription`.