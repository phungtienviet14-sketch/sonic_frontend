# Bằng chứng TDD — đợt sửa theo báo cáo rà soát frontend

Ngày: **2026-07-27** · Nhánh: `fix/ra-soat-frontend-27-07` · 9 commit
Nguồn kế hoạch: [ra_soat_frontend_27_07.md](../ra_soat_frontend_27_07.md) (Phase 0–4 của kế hoạch 7 phase)

Ràng buộc của đợt này: **chỉ sửa `sonic_parent_frontend`**, cấm chạm `sonic_backend` — backend là chuẩn.
Tài khoản test `bome1@gmail.com` **giữ nguyên** theo quyết định chủ dự án (môi trường dev).

---

## 1. Kiểm tra hợp đồng backend trước khi bắt đầu

Backend đã đi **56 commit** kể từ commit cuối chạm mặt phụ huynh (`6f5db59`).

```
git log 6f5db59..HEAD -- app/api/parent_api.py app/db/parent_crud.py \
                         app/services/curriculum.py app/services/math_roadmap.py docker/init.sql
→ rỗng
```

**Hợp đồng API không đổi** → báo cáo rà soát còn nguyên giá trị.

Phát sinh **một việc mới** từ commit `7fe5461` (*đổi nhãn 29.535 dòng `story` → `listening_short`*):
tab Lịch sử in `activity_type` thô và `labelCode` chỉ phủ 1/10 giá trị → ba mẹ sẽ đọc phải chữ
`listening_short`. Đưa vào kế hoạch thành mục **§10**.

## 2. Test runner (Step 0)

Repo **chưa có test runner nào** (`scripts.test` không tồn tại, devDep duy nhất là `vite@^8.0.14`).
Package manager: **npm** (`package-lock.json`), node v24.18.0 / npm 11.16.0.

| Placeholder | Lệnh thật |
|---|---|
| `<test>` | `npm test` (`vitest run`) |
| `<coverage>` | `npm run test:coverage` |
| `<lint>` | `npm run lint` (`eslint js`) |

## 3. Hành trình người dùng

Lấy từ báo cáo rà soát, không bịa thêm:

1. Là **ba mẹ**, tôi muốn chỉnh một mục trong Cấu hình mà **không bị đổi ngầm** mục khác, để robot dạy đúng cách tôi đã chọn.
2. Là **ba mẹ**, khi nhập sai tôi muốn **đọc hiểu được lỗi**, để biết phải sửa gì.
3. Là **ba mẹ**, khi hệ thống hỏng tôi muốn **được báo là hỏng**, để không tưởng nhầm bé vẫn ổn.
4. Là **ba mẹ**, tôi muốn trang **Gói Live** trông như phần còn lại của app và cho tôi thấy **tiền đã nạp / sắp hết**, để tôi kiểm soát được chi tiêu cho con.
5. Là **ba mẹ**, tôi muốn **sắp xếp lộ trình** và **biết bé đang học bài nào**, để dạy con theo thứ tự tôi muốn.
6. Là **ba mẹ**, tôi muốn tìm từ theo **chủ đề và cấp độ** trong 1.969 từ, thay vì mò bằng một ô tìm chữ.
7. Là **ba mẹ**, tôi muốn biết **con trả lời gì mà sai** và **đáp án đúng là gì**, để giảng lại cho con.
8. Là **ba mẹ**, tôi muốn mọi màn gọi **một cấp độ bằng một tên**, để không hoang mang.

## 4. Từng chặng RED → GREEN

### Phase 0 — lưới an toàn · `c608461`
Repo có 0 test / 0 lint / 0 CI. Dựng Vitest + jsdom + ESLint + 9 test nền cho hàm thuần không đổi.
Không đổi hành vi sản phẩm.

```
npm test       → Test Files 1 passed (1) / Tests 9 passed (9)
npm run build  → built in 506ms
npm run lint   → 2 lỗi CÓ SẴN (không phải lỗi cấu hình):
                 childMenu.js:165 'renderNextLessonPanel' is defined but never used
                 live.js:188 'err' is defined but never used
```

> Ngay lần chạy lint đầu tiên, **ESLint độc lập xác nhận phát hiện §4.3** — 42 dòng code chết.

### Phase 1 — 4 lỗi dữ liệu · RED `9fa0aa9` → GREEN `d95c070`

| RED | GREEN |
|---|---|
| `Tests 30 failed \| 9 passed (39)`<br>`TypeError: childCardState is not a function` | `Test Files 4 passed (4) / Tests 39 passed (39)`<br>`npm run build → built in 140ms` |

Đóng §2.1, §2.2, §2.4, §2.6.

**Hệ quả dây chuyền bắt buộc phải sửa kèm:** đổi ngữ nghĩa `overviewCache` (`null` = lỗi) làm 3 chỗ
khác đang ghi `= null` trở thành sai — `config.js` sau khi lưu, `dashboard.js` sau khi sửa hồ sơ bé,
và `childMenu.loadOverview()` kiểm truthy. Không sửa kèm thì bug §2.4 chỉ chuyển chỗ.

### Phase 2 — trang Live · RED `b68401b` → GREEN `f080487`

| RED | GREEN |
|---|---|
| `Failed Tests 19`<br>`TypeError: buildLiveView is not a function` | `Test Files 5 passed (5) / Tests 58 passed (58)` |

Đóng §2.3, §4.4. Lint giảm 2 → 1 lỗi.

> ⚠️ Lần chạy RED **đầu tiên** đỏ vì **hỏng setup** (`fileURLToPath` ném *"The URL must be of scheme file"* —
> qua transform của Vite, `import.meta.url` không còn là URL `file:`). Đó **không phải RED hợp lệ**;
> đã sửa cách đọc file (`process.cwd()`) rồi chạy lại mới lấy được RED thật.

**Phép kiểm sinh ra ở đây, đáng giữ nhất cả đợt — hợp đồng CSS:** test đọc `styles.css` thật rồi đối
chiếu **từng class** mà `renderLivePage` sinh ra. Nó bắt được đúng loại lỗi §2.3 và về sau còn bắt
thêm một class ma nữa ở Phase 3.

### Phase 3 — Lộ trình Anh · RED `7c36c19` → GREEN `654bd74`

| RED | GREEN |
|---|---|
| `Failed Tests 19`<br>`TypeError: lessonStatusView is not a function` | `Test Files 6 passed (6) / Tests 77 passed (77)`<br>`npm run build → built in 336ms` |

Đóng §4.1, §4.2, §2.7, §5.3, §5.4.

**Phát hiện mới do chính test hợp đồng CSS bắt được:** class `lesson-card` cũng là **class ma** —
1 lần trong markup, **0 lần** trong `styles.css`, **0 lần** làm selector JS. Đã gỡ; thẻ bài vốn được
`surface` lo hết.

### Phase 4 — Báo cáo · RED `2e45b1a` → GREEN `15dcafa`

| RED | GREEN |
|---|---|
| `Tests 5 failed \| 79 passed (84)`<br>`expected 'Mới bắt đầu' to be 'Vỡ lòng'`<br>`expected 'listening_short' to be 'bài nghe ngắn'`<br>`TypeError: buildHistoryRows is not a function` | `Test Files 7 passed (7) / Tests 92 passed (92)`<br>`npm run lint → 0 lỗi`<br>`npm run build → built in 213ms` |

Đóng §4.3, §4.5, §5.5, §5.2a, §10. **Lint sạch hoàn toàn** — lỗi `renderNextLessonPanel` biến mất vì
panel đã được gọi thật.

## 5. Bảng bảo đảm

| # | Điều được bảo đảm | Test | Loại | Kết quả |
|---|---|---|---|---|
| 1 | Danh sách tính cách phủ hết giá trị backend lưu được, gồm default `friendly` | `components/config.test.js` → `PERSONALITY_OPTIONS` | unit | PASS |
| 2 | Payload cấu hình không gửi 4 trường Toán hệ thống (chống lost update) | `components/config.test.js` → `buildTeachingConfigPayload` | unit | PASS |
| 3 | `english_enabled=false` và `topics_blocked=[]` vẫn gửi được | `components/config.test.js` | unit | PASS |
| 4 | Số phút bị kẹp vào 5..600 trước khi gửi | `components/config.test.js` | unit | PASS |
| 5 | Lỗi 422 dạng mảng của FastAPI ra câu tiếng Việt, không ra `[object Object]` | `api.test.js` → `readApiError` | unit | PASS |
| 6 | Ràng buộc nhập liệu soi gương `parent_api.py` | `api.test.js` → `BACKEND_LIMITS` | unit | PASS |
| 7 | Thẻ bé phân biệt đang tải / có dữ liệu / **lỗi**, không hiện 0 khi hỏng | `components/dashboard.test.js` → `childCardState` | unit | PASS |
| 8 | Mọi class trang Live tồn tại thật trong `styles.css` | `components/live.test.js` | hợp đồng | PASS |
| 9 | Nút luôn kèm class nền `btn` | `components/live.test.js` | hợp đồng | PASS |
| 10 | Trần chi tiêu `0` ≠ `null`, đi vòng tròn không mất nghĩa | `components/live.test.js` | unit | PASS |
| 11 | `spent_today_unknown` hiện "chưa đo được", không bịa 0đ | `components/live.test.js` | unit | PASS |
| 12 | Lịch sử nạp hiện ra; `low_balance` cảnh báo trước khi ví về 0 | `components/live.test.js` | unit | PASS |
| 13 | Thẻ bài hiện trạng thái lộ trình (Đang học / Đã xong / Chưa mở) | `components/curriculum.test.js` | unit | PASS |
| 14 | Đổi thứ tự dựng đúng 2 lệnh hoán đổi **giá trị** `position` (kể cả position thưa) | `components/curriculum.test.js` → `planReorder` | unit | PASS |
| 15 | Bài đầu/cuối không sinh lệnh vô nghĩa | `components/curriculum.test.js` | unit | PASS |
| 16 | Giữ nguyên bài mẫu → clone (giữ level+topic gốc); có sửa → tự tạo với cấp đã chọn | `components/curriculum.test.js` → `decideLessonCreate` | unit | PASS |
| 17 | Mọi class thẻ bài tồn tại thật trong `styles.css` | `components/curriculum.test.js` | hợp đồng | PASS |
| 18 | Một cấp độ chỉ có một tên trên mọi màn | `utils.test.js` → `formatLevel` vs `englishLevelOptions` | hợp đồng | PASS |
| 19 | 10 loại hoạt động backend sinh ra đều có nhãn tiếng Việt | `utils.test.js` → `labelCode` | hợp đồng | PASS |
| 20 | Lịch sử giữ câu trả lời của bé + đáp án đúng + điểm | `components/report.test.js` → `buildHistoryRows` | unit | PASS |
| 21 | Lịch sử không lộ mã kỹ thuật (`listening_short`, `meaning_quiz`) | `components/report.test.js` | unit | PASS |
| 22 | Hàm nhãn xử lý null/0 đúng, không nổ | `utils.test.js` | unit | PASS |

## 6. Kiểm chứng trong trình duyệt thật

Dự án này có bài học: **3 bug từng lọt qua unit test**, nghiệm thu trên máy chạy thật mới là chuẩn.
Đo trên dev server `localhost:5173` với `styles.css` thật.

| Kiểm | Kết quả đo |
|---|---|
| Trang đăng ký boot | render sạch, **0 lỗi console**, `minlength="8"` có mặt, hiện "Tối thiểu 8 ký tự." |
| Nút "Lưu" trang Live | `padding 10px 16px` · `radius 8px` · `min-height 42px` · `inline-flex` · nền `rgb(249,115,100)` |
| Khối `surface` trang Live | nền `rgb(255,255,255)` · `radius 8px` · `padding 20px` |
| Nội dung trang Live | "Lịch sử nạp" + mục "100.000đ" hiện ra |
| 3 thẻ bài Lộ trình | `["Đã xong", "Đang học", "Chưa mở"]` |
| Nút đổi thứ tự | khoá ở bài đầu (lên) và bài cuối (xuống), mở ở bài giữa |
| Nhãn cấp độ | `beginner="Vỡ lòng"` == `pre_a1="Vỡ lòng"`; `elementary="Cơ bản"` == `a1="Cơ bản"` |
| Nhãn hoạt động | `listening_short="bài nghe ngắn"`, `meaning_quiz="câu đố nghĩa"`, `vocabulary_intro="dạy từ mới"` |
| Lịch sử | `Từ "cat" nghĩa là gì?` → bé trả lời "con chó", đáp án đúng "con mèo", loại "câu đố nghĩa" |

## 7. Độ phủ và những chỗ CHƯA phủ

```
npm run test:coverage
All files   | % Stmts 8.45 | % Branch 11.4 | % Funcs 7.98 | % Lines 8.14
Statements  : 8.45% (167/1974)
```

**8,45% — dưới xa mốc 80% của quy trình TDD. Nói thẳng chứ không tô hồng.**

Vì sao: app là ~7.500 dòng **render bằng chuỗi HTML + gắn sự kiện**. 92 test nhắm vào phần **logic
thuần** đã tách ra được (nhãn, dựng payload, đọc lỗi API, tính hoán đổi thứ tự, dựng view, hợp đồng
CSS) — đúng những chỗ 4 phase này sửa. Phần thân render và tầng gắn sự kiện chưa có unit test;
chúng được nghiệm thu bằng đo trong trình duyệt ở §6.

Đưa lên 80% đòi hỏi test cả tầng render/wiring — khối lượng ngang Phase 6, chưa làm trong đợt này.

**Chưa chứng minh được:**
- `minlength` có **thật sự chặn** khi gõ 6 ký tự hay không: `validity.tooShort` vẫn `false` vì nhập
  qua automation không bật cờ "dirty value" của HTML5. Thuộc tính đã đúng theo spec; cần gõ tay 1 lần
  để xác nhận. Kể cả HTML5 bị bỏ qua thì 422 từ server giờ cũng ra câu đọc được.
- Toàn bộ đường đi có backend thật (đăng nhập → chọn bé → lưu cấu hình → sửa lộ trình): dev server
  đang trỏ `VITE_API_URL=http://localhost:8000` mà backend cục bộ không chạy. Các phép đo ở §6 tiêm
  component vào trang dev nên đo được markup + CSS thật, **không** đo được vòng gọi API.

## 8. Chưa làm — và vì sao

| Mục | Lý do |
|---|---|
| Phase 5 (Riêng tư, Test chat), Phase 6 (hạ tầng, a11y, CI) | Chủ dự án chọn chỉ chạy Phase 3+4 trong đợt này |
| §3.1 tài khoản test `bome1@gmail.com` | Quyết định chủ dự án: môi trường dev, giữ nguyên. **Phải xoá trước khi có khách thật** |
| §3.2 JWT trong query string WS | Cần endpoint ticket TTL ngắn ở backend — đợt này cấm sửa backend |
| §3.5 Quên mật khẩu | Backend không có endpoint reset nào |
| §3.4 **xoá** `preferences` | Không có `DELETE`; chỉ hiện được (Phase 5) |
| §2.5 cảnh báo khi hướng dẫn riêng bị thay `***` | Nằm ở Phase 5 |

## 9. Bằng chứng cho squash merge

Nếu 9 commit này bị squash, giữ lại đoạn sau:

```
Phase 0  c608461  lưới an toàn      →  9 test xanh, lint bắt 2 lỗi có sẵn
Phase 1  9fa0aa9  RED               →  30 failed | 9 passed
         d95c070  GREEN             →  39/39 · build 140ms
Phase 2  b68401b  RED               →  19 failed
         f080487  GREEN             →  58/58 · nút Live có padding thật
Phase 3  7c36c19  RED               →  19 failed
         654bd74  GREEN             →  77/77 · build 336ms
Phase 4  2e45b1a  RED               →  5 failed | 79 passed
         15dcafa  GREEN             →  92/92 · lint 0 lỗi · build 213ms

Độ phủ cuối: 8,45% statements — dưới mốc 80%, xem §7 để biết lý do và
phần chưa phủ. Không refactor nào chạy sau GREEN (bước Refactor bỏ trống).
```
