# CI/CD — GitHub Actions (kiểm) + Vercel (deploy)

> **Hai hệ thống rời nhau.** GitHub Actions *kiểm* mã. Vercel *deploy* mã.
> Vercel **không** chờ Actions. Hiểu sai chỗ này là hiểu sai toàn bộ trang này.

## Hiện trạng

| Việc | Ai làm | Kích hoạt |
|---|---|---|
| Lint + test + build | GitHub Actions — `.github/workflows/ci.yml` | mọi PR, push `main`, bấm tay |
| Deploy Preview | Vercel GitHub App | mọi push lên nhánh **không phải** `main` |
| Deploy Production | Vercel GitHub App | mọi push lên `main` |

Trước 08/2026 repo này **không có workflow nào** — lint/test/build chưa từng chạy tự động lần
nào, dù `npm run lint` và `npm run test` đã có sẵn trong `package.json`.

## Luồng

```
git push <nhánh>  → Actions: ci (lint → test → build)
                  → Vercel : deploy Preview (URL riêng cho nhánh đó)

git push main     → Actions: ci
                  → Vercel : deploy PRODUCTION   ⚠️ CHẠY SONG SONG, KHÔNG CHỜ ci
```

### ⚠️ CI hiện chưa chặn được deploy hỏng

Vercel bám sự kiện git push, độc lập hoàn toàn với GitHub Actions. Push một bản làm vỡ
`npm run build` lên `main` thì:

- Actions báo **đỏ** — bạn biết là hỏng;
- Vercel vẫn nhận bản đó. Build vỡ thì Vercel giữ nguyên bản deploy cũ (build fail = không
  promote), nhưng bản **build được mà sai logic** thì lên thẳng production.

Nói cách khác: CI hôm nay là **chuông báo**, chưa phải **hàng rào**.

## Bật hàng rào thật (branch protection)

Repo này **public** nên GitHub Free có branch protection (backend private thì **không** — xem
`sonic_backend/docs/cicd.md`). Chưa bật vì đó là đổi cách làm việc: bật xong sẽ **không push
thẳng lên `main` được nữa**, mọi thay đổi phải qua PR.

Muốn bật, chạy đúng lệnh này (sau khi `ci` đã chạy ít nhất một lần để GitHub biết tên check):

```bash
gh api -X PUT repos/phungtienviet14-sketch/sonic_frontend/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["ci"] },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
```

Gỡ ra nếu thấy vướng:

```bash
gh api -X DELETE repos/phungtienviet14-sketch/sonic_frontend/branches/main/protection
```

## Biến môi trường

Build đọc các biến `VITE_*` (xem `.env.example` — chỉ tên biến, không có giá trị):
`VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FACEBOOK_APP_ID`, `VITE_FACEBOOK_GRAPH_VERSION`.

- **Vercel:** đặt trong Project Settings → Environment Variables (Preview / Production riêng).
- **GitHub Actions:** job `ci` **không cần** biến nào. `npm run build` chạy được với giá trị rỗng
  vì Vite thay biến thiếu bằng `undefined` lúc build. CI ở đây kiểm *mã biên dịch được*, không
  kiểm *cấu hình đúng*. `gh secret list` trên repo này đang **rỗng** — đúng như mong đợi.

> ⚠️ Biến `VITE_*` đi **thẳng vào bundle** mà trình duyệt tải về. Đừng bao giờ đặt secret thật
> (API key server, client secret) vào biến `VITE_*` — ai mở DevTools cũng đọc được.

## Node

`.nvmrc` ghi `22`. **Cả CI lẫn Vercel đều đọc file này**, nên hai bên luôn cùng một phiên bản.
Đổi Node = sửa đúng một dòng ở đó (và nhớ rằng nó đổi luôn runtime build production).

vite 8 / vitest 4 yêu cầu Node `>=22.12`.

## Rollback

Vercel giữ mọi bản deploy cũ, rollback không cần build lại:

1. **Vercel Dashboard** → project → tab **Deployments** → chọn bản tốt gần nhất → menu `...` →
   **Promote to Production**. Vài giây, không đụng git.
2. **Bằng git** (khi muốn `main` cũng khớp): `git revert <sha-xấu>` rồi push. Vercel deploy lại.
   Chậm hơn nhưng git và production không lệch nhau.

> Cách 1 nhanh hơn nhưng làm `main` **lệch** với thứ đang chạy. Dùng để cầm máu, rồi revert bằng
> git ngay sau đó cho khớp lại.

## Chạy tại máy

```bash
npm ci
```

```bash
npm run lint
```

```bash
npm run test
```

```bash
npm run build
```

Bốn lệnh này chính là bốn bước job `ci` chạy (dùng `npm ci`, **không** `npm install` — để khớp
đúng `package-lock.json`). Xanh ở máy thì xanh trên CI.
