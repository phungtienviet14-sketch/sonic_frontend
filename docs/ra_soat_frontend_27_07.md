# Rà soát frontend ba mẹ đối chiếu nghiệp vụ backend

Ngày: **2026-07-27** · Phạm vi: `sonic_parent_frontend/` (7.566 dòng) đối chiếu
`sonic_backend/app/api/parent_api.py`, `app/db/parent_crud.py`, `app/services/curriculum.py`,
`app/services/math_roadmap.py`, `app/services/prompt_builder.py`, `docker/init.sql` và
`sonic_backend/docs/bao_cao_nghiep_vu_toan_he_thong.md`.

> **Chưa sửa code.** Tài liệu này chỉ nêu vấn đề + bằng chứng (file:dòng) + mức ưu tiên.
> Mọi khẳng định dưới đây đều đã đọc code hai đầu để đối chiếu, không suy đoán.

---

## 1. Tóm tắt điều hành

Frontend **bám nghiệp vụ khá sát** — 36/38 endpoint phụ huynh đã có client, nhãn thân thiện
(Vỡ lòng/Cơ bản/Khá, ⚪🟡🟢) đúng như §9 báo cáo nghiệp vụ, escape HTML kỷ luật, tải song song
và cô lập lỗi từng nguồn. Vấn đề nằm ở **rìa**: một bug âm thầm đổi dữ liệu, một trang gần như
không có CSS, và một lớp nghiệp vụ backend đã làm xong nhưng UI chưa bày ra.

| # | Vấn đề | Mức | Ảnh hưởng |
|---|---|---|---|
| 2.1 | Lưu Cấu hình **âm thầm đổi tính cách robot** `friendly` → `playful` cho **mọi bé mới** | 🔴 P0 | Sai dữ liệu, ba mẹ không hề bấm |
| 3.1 | Tài khoản demo `bome1@gmail.com` / `123456` **hardcode sẵn trong form đăng nhập** | 🔴 P0 | Rò tài khoản thật, mời dò mật khẩu |
| 2.3 | Trang **Gói Live** dùng bộ class CSS không tồn tại → gần như không có style | 🔴 P0 | Trang tính tiền trông như trang lỗi |
| 2.2 | Lỗi 422 hiện ra màn hình là **`[object Object]`** | 🟠 P1 | Ba mẹ không biết sai ở đâu |
| 2.5 | Hướng dẫn riêng bị lọc injection → **thay bằng `***` không báo gì** | 🟠 P1 | Mất nội dung ba mẹ gõ, im lặng |
| 2.4 | Overview lỗi → thẻ bé hiện **toàn số 0 + chip "Ổn định"** | 🟠 P1 | Nói dối ba mẹ là bé ổn |
| 4.x | 8 nhóm nghiệp vụ backend đã có API nhưng **UI không bày** | 🟠 P1 | Tính năng đã trả tiền làm mà không dùng được |
| 5.x | Nợ kỹ thuật: 0 test, 0 lint, 0 CI, CDN `@latest`, `alert/confirm/prompt` | 🟡 P2 | Rủi ro hồi quy khi sửa |

---

## 2. Lỗi thật — ảnh hưởng dữ liệu và người dùng

### 2.1 🔴 Lưu Cấu hình âm thầm đổi tính cách robot của mọi bé mới

**Bằng chứng:**
- `docker/init.sql:46` — `personality VARCHAR(50) DEFAULT 'friendly'`
- `parent_crud.py:155` — tạo bé mới chỉ `INSERT INTO teaching_config (user_id) VALUES ($1)`
  → **mọi bé mới có `personality = 'friendly'`**
- `js/components/config.js:77-81` — `<select id="personality">` chỉ có **3** option:
  `playful` / `patient` / `strict`. **Không có `friendly`.**
- `js/components/config.js:294` — khi lưu: `personality: document.getElementById('personality').value`

**Chuyện gì xảy ra:** giá trị `friendly` không khớp option nào → trình duyệt chọn option đầu
(`playful` — "Vui nhộn"). Ba mẹ mở Cấu hình, chỉnh **một thứ khác** (ví dụ số phút/ngày), bấm Lưu
→ tính cách robot bị ghi đè thành `playful` mà họ không hề chạm vào ô đó.

Backend có phân biệt thật: `prompt_builder.py:60-66` map `friendly` → *"robot thông minh, vui vẻ,
thân thiện"* còn `playful` → *"nhí nhảnh, biến bài học thành trò chơi ngắn"*. Persona bơm thẳng
vào system prompt → giọng dạy của robot thực sự đổi.

**Cùng lớp lỗi, cần rà chung:** `parent_crud.py:489-495` đặt default đọc-ra là `friendly`/`high`/
`vi_primary`, còn `config.js:85` lại fallback `encouragement_level || 'medium'`. Trường hợp này
vô hại vì `high` có trong danh sách option, nhưng logic default đang lệch ở 2 nơi.

### 2.2 🟠 Lỗi kiểm tra dữ liệu (422) hiện ra `[object Object]`

**Bằng chứng:**
- `js/api.js:66` — `new Error(data.detail || data.error || response.statusText)`
- Backend **không đăng ký `exception_handler` nào** (`grep -rn "exception_handler" app/` → rỗng)
  → FastAPI trả 422 mặc định: `{"detail": [ {...}, ... ]}` — **detail là MẢNG object**
- `new Error([{...}])` → `error.message` = `"[object Object]"`

**Đường chạm thật:**

| Nơi | Ràng buộc backend | Frontend cho phép |
|---|---|---|
| Đăng ký | `password: min_length=8` (`parent_api.py:309`) | ô mật khẩu **không có `minlength`** (`auth.js:322`) |
| Cấu hình | `daily_limit_minutes: le=600` (`parent_api.py:369`) | `<input max="1000">` (`config.js:93`) |
| Thêm bé | `age: ge=1, le=18` (`parent_api.py:339`) | `<input max="15">` (`dashboard.js:223`) — chặt hơn backend, và **lệch với form Sửa bé `max="18"`** (`dashboard.js:291`) |

Ba mẹ nhập mật khẩu 6 ký tự khi đăng ký → nhận đúng dòng chữ `[object Object]`.

### 2.3 🔴 Trang "Gói Live" viết bằng bộ class CSS không tồn tại

`js/components/live.js` dùng một từ vựng class khác hẳn phần còn lại của app. Đối chiếu
`styles.css` (2.452 dòng):

| Class dùng trong `live.js` | Có trong `styles.css`? |
|---|---|
| `.card` (5 chỗ) | ❌ (chỉ có `.card-loading-body`) |
| `.btn-icon` | ❌ |
| `.switch-row` | ❌ |
| `.list-plain` | ❌ |
| `.big-number` | ❌ |
| `.text-danger` | ❌ |
| `class="btn-primary"` (thiếu `btn`) | ⚠️ `.btn-primary:222` chỉ đặt **màu**; padding/bo góc/flex nằm ở `.btn:192` |

Cả app dùng `class="surface ..."` + `class="btn btn-primary"`. Trang Live là trang **chạm tiền
của ba mẹ** — nó đang render như HTML thô: khối không viền, nút "Lưu" không padding.

### 2.4 🟠 Overview lỗi → thẻ bé hiện toàn số 0 kèm chip "Ổn định"

**Bằng chứng:** `js/components/dashboard.js:43-50`

```js
} catch (error) {
    console.warn(...);
    state.overviewCache[child.user_id] = null;   // ← ghi KEY với giá trị null
}
```

`renderChildCard` (`dashboard.js:384`) phân biệt "đang tải" bằng `if (!(child.user_id in state.overviewCache))`.
Sau `catch`, **key đã tồn tại** → coi như tải xong → vẽ thẻ với `overview = null`:
`0/30 phút`, `0 lượt Anh`, `0 lượt Toán`, và chip `alerts.length ? 'warning' : 'ok'` → **"Ổn định"**.

Backend chỉ trả 404 khi route không tồn tại; lỗi DB trả 500 → rơi thẳng vào nhánh này
(`overviewFallback.js:7` chỉ fallback khi `status === 404`). Ba mẹ nhìn thấy "bé ổn, chưa học phút
nào" trong khi thực tế là backend hỏng. Đây là kiểu **im lặng nói dối** nguy hiểm nhất trên một
dashboard giám sát trẻ.

### 2.5 🟠 Hướng dẫn riêng bị thay bằng `***` mà không báo

`parent_api.py:530-532` → `sanitize_parent_instruction` → nếu `check_prompt_injection` bắt được
(regex + một call DeepSeek phân loại) thì **thay TOÀN BỘ text bằng `"***"`** (`parent_api.py:127-131`).

Frontend (`config.js:319-322`) chỉ thấy `{"message": "Cap nhat cau hinh thanh cong"}` → hiện toast
"Đã lưu cấu hình" → điều hướng đi. Lần sau mở lại, ô "Hướng dẫn riêng" chỉ còn `***`.

Regex `r"act\s+as\s+"` bắt cả câu vô hại tiếng Anh, và `check_prompt_injection` fail-open khi
DeepSeek lỗi. Nghĩa là ba mẹ gõ tâm huyết 1.500 ký tự có thể mất trắng, không một dòng cảnh báo.
→ Backend nên trả cờ `sanitized: true`; frontend nên hiện cảnh báo. Hiện **cả hai đầu đều không có**.

### 2.6 🟡 Round-trip cấu hình Toán ghi đè giá trị hệ thống (lost update)

`config.js:304-309` cố ý gửi lại `math_level` / `math_operations` / `math_difficulty` /
`math_word_problems` đọc lúc mở trang, kèm chú thích *"để KHÔNG ghi đè null"*.

Lý do đó **không đúng**: `parent_api.py:524` đã `exclude_unset=True` + lọc `if v is not None`
→ trường không gửi thì không bị đụng. Việc gửi lại biến thành **lost update**: nếu hệ thống đổi
`math_level` giữa lúc ba mẹ mở trang và bấm Lưu, giá trị cũ được ghi đè ngược trở lại.

Rủi ro thực tế thấp (nghiệp vụ Toán đọc `child_math_level_state` chứ không đọc
`teaching_config.math_level` khi bật `MATH_LESSON_MODE_ENABLED` — §7 báo cáo nghiệp vụ), nhưng
đây là mã sai lý do, sẽ cắn khi ai đó tin vào chú thích.

### 2.7 🟡 Bài tự tạo luôn bị gán cấp "Vỡ lòng"

`curriculum.js:340` — `api.createChildLesson(childId, { title, level: 'pre_a1', word_ids })`
**hardcode `pre_a1`** cho mọi bài ba mẹ tạo, kể cả khi nạp từ một bài mẫu cấp `a2`.

Backend chấp nhận `pre_a1|a1|a2` (`parent_api.py:841`). Hệ quả: thẻ bài trong Lộ trình luôn hiện
"Vỡ lòng" (`curriculum.js:24`) dù tập từ là A2; báo cáo và bộ lọc theo level bị nhiễu.

**Liên quan:** `api.assignLessonTemplate()` (đường **clone bài mẫu** — backend giữ nguyên
`level` + `topic` gốc, `parent_api.py:833-836`) **có trong `api.js:287` nhưng KHÔNG nơi nào gọi**.
Builder luôn đi đường "tạo bài mới từ word_ids" → mất `level` và mất `topic`.

---

## 3. Bảo mật & quyền riêng tư

### 3.1 🔴 Tài khoản demo hardcode trong form đăng nhập production

`js/components/auth.js:319, 322`:

```html
<input type="email"    id="email"    value="${isRegister ? '' : 'bome1@gmail.com'}">
<input type="password" id="password" value="${isRegister ? '' : '123456'}">
```

Có từ ít nhất commit `040258c` (30/05/2026), vẫn đang chạy. Đây là **credential của một tài khoản
ba mẹ trên DB dùng chung** (CLAUDE.md: máy dev và VPS trỏ cùng một Neon DB). Bất kỳ ai mở trang
đăng nhập đều được điền sẵn và chỉ cần bấm Đăng nhập.

Thêm nữa `123456` chỉ 6 ký tự — **không qua nổi ràng buộc đăng ký `min_length=8`**, tức đây là
tài khoản cũ tạo trước khi siết luật. Ràng buộc mật khẩu cũng đang lệch nhau ở backend:
đăng ký `min_length=8` (`parent_api.py:309`) nhưng đổi mật khẩu chỉ `min_length=6`
(`parent_api.py:350`) → đăng ký 8 xong đổi về 6 là hợp lệ.

### 3.2 🟠 JWT ba mẹ nằm trong query string WebSocket

`js/components/testChat.js:96`:
```js
const url = `${wsBase}/api/parents/test-chat/ws?token=${encodeURIComponent(token)}&child_id=...`;
```

Backend có ghi nhận hạn chế này (`web_test_chat.py:7-8`: *"browser không đặt được header trên
WebSocket"*) — đúng về kỹ thuật, nhưng hệ quả là **JWT 7 ngày** đi vào access log của Caddy, log
proxy, và `Referer` nếu có redirect. Cách chuẩn: đổi lấy **ticket dùng-một-lần TTL ngắn** qua REST
rồi mới mở WS. Chưa có ở cả hai đầu.

### 3.3 🟠 Chuỗi cung ứng: CDN `@latest`, không SRI, không CSP

`index.html:15-16`:
```html
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
```

- `@latest` = **không pin version** → unpkg đổi bản là app đổi hành vi/gãy, không qua review.
- `chart.js` không có tag version → cùng vấn đề.
- **Không có `integrity` (SRI)** trên cả hai.
- `vercel.json` (7 dòng) **không cấu hình `headers`** → không CSP, không `X-Content-Type-Options`,
  không `Referrer-Policy`.
- Token lưu `localStorage` (`api.js:40`) → bất kỳ script bên thứ ba nào bị chiếm cũng đọc được.

Ba yếu tố cộng lại: một lần unpkg bị chèn mã là toàn bộ JWT phụ huynh ra ngoài. Chưa kể
`dashboard.js:32` có `onclick="location.reload()"` inline — sẽ vỡ ngay khi thêm CSP nghiêm.
Nghịch lý: dự án **đã có Vite**, không có lý do gì phải nạp 2 thư viện này qua CDN.

### 3.4 🟠 Trang "Quyền riêng tư" hứa rộng hơn thứ nó làm được

`privacy.js:50` in ra: *"Ba mẹ toàn quyền kiểm soát dữ liệu của bé. **Mọi thông tin dưới đây**
có thể xem và xóa bất cứ lúc nào."*

Trang này bày 2 thứ: `user_memory` (GĐ4a) và voiceprint (GĐ4b). Nhưng backend còn **một kho dữ
liệu thứ ba về bé mà robot tự ghi**:

- `websockets.py:255` gọi `crud.update_user_preferences(...)` → ghi `users.preferences` (JSONB)
- `prompt_builder.py:53, 68` bơm thẳng vào system prompt:
  `f"Bé trong nhà tên {name}, {age} tuổi. **Sở thích: {prefs}**."`
- `parent_crud.py:472` có trả `preferences` trong `overview.child` — **frontend không đọc, không
  hiện, không xóa được**

Nghĩa là robot đang tích luỹ hồ sơ sở thích của trẻ, dùng nó mỗi lượt, và ba mẹ **không có đường
nào để xem hay xoá** ngoài việc xoá cả hồ sơ bé. Câu chữ trên trang đang nói quá — với dữ liệu
trẻ em và Luật BVDLCN 2025 thì đây là rủi ro tuân thủ, không chỉ là thiếu tính năng.

### 3.5 🟡 Không có "Quên mật khẩu" ở bất kỳ đâu

`grep -riE "forgot|reset.?password"` → **0 kết quả ở cả frontend lẫn `parent_api.py`**.
Ba mẹ quên mật khẩu = mất tài khoản (trừ khi họ đăng nhập bằng Google/Facebook). Cũng không có xác
minh email khi đăng ký. Đây là **gap nghiệp vụ hai đầu**, backend phải làm trước.

---

## 4. Nghiệp vụ backend đã có nhưng UI chưa bày

Phần này là "tiền đã trả mà không dùng": backend hoàn thành, API sống, frontend bỏ trống.

### 4.1 Lộ trình Tiếng Anh — mất 2 trong 4 quyền của ba mẹ

`PUT /children/{id}/lessons/{lesson_id}` nhận `title` · `word_ids` · **`status`** (`locked|active|done`)
· **`position`** (`parent_api.py:762-766`). `serialize_roadmap` cũng **trả về cả `status` và
`position`** (`curriculum.py:94-95`).

`curriculum.js:395-398` chỉ gửi `title` + `word_ids`. Hệ quả:
- Ba mẹ **không sắp xếp lại thứ tự bài** được — dù "lộ trình" theo định nghĩa là có thứ tự và
  planner lấy bài kế theo `position ASC` (`curriculum.py:115`).
- Ba mẹ **không khoá/mở bài** được, và **không nhìn thấy bé đang ở bài nào**: thẻ bài chỉ hiện
  `progress` suy ra từ số từ đã thuộc (`curriculum.js:178`), không hiện `status = active`.
  Trong khi tab Lộ trình **Toán** thì có ("Bé đang ở đây", `mathRoadmap.js:116`). Hai màn cùng
  khái niệm mà một màn có, một màn không.

### 4.2 Bộ chọn từ vựng bỏ qua 2/3 bộ lọc backend cung cấp

`GET /vocabulary` nhận `q` · **`topic`** · **`level`** · `limit` (`parent_api.py:813-821`).
`api.searchVocabulary` (`api.js:277`) có đủ 3 tham số — nhưng `curriculum.js:406, 415` gọi
`api.searchVocabulary(searchQuery)` → **chỉ `q`**.

Ngân hàng từ có **1.969 từ / 22 chủ đề / 3 cấp** (§6 báo cáo nghiệp vụ). Ba mẹ chỉ có một ô
tìm-theo-chữ, mặc định 30 kết quả, không lọc được chủ đề hay cấp.

Tương tự `GET /lessons/templates?level=` — `api.getLessonTemplates(level)` hỗ trợ, nhưng
`curriculum.js:93` gọi `api.getLessonTemplates()` không tham số → **toàn bộ bài mẫu đổ vào một
thẻ `<select>` phẳng**, không nhóm, không lọc.

### 4.3 `next_recommendations` — code đã viết xong nhưng chết

`GET /children/{id}/overview` trả `next_recommendations` (`parent_crud.py:461`).

`childMenu.js:165-206` có **`renderNextLessonPanel()` viết đầy đủ** (đề xuất chính, lý do, kỹ năng,
mức thành thạo, tín hiệu ưu tiên, các lựa chọn tiếp theo) — **không nơi nào gọi**:

```
$ grep -rn "renderNextLessonPanel" js/
js/components/childMenu.js:165:function renderNextLessonPanel(overview) {     ← chỉ có định nghĩa
```

`renderOverviewPanel` (`childMenu.js:113`) không render nó. Kéo theo `buildSourceSignals` và
`renderRecommendationRow` trong `childMenu.js` cũng chỉ phục vụ code chết. Ba mẹ mở "Không gian
học tập" của bé **không thấy đề xuất bài kế** — dù backend đã tính sẵn.

### 4.4 Ví Live: thiếu lịch sử nạp và cảnh báo sắp hết tiền

- `GET /live/topups` có endpoint (`parent_api.py:1035`), có client `api.getLiveTopups()`
  (`api.js:206`) — **0 nơi gọi**. Ba mẹ chuyển khoản xong không có cách nào tự kiểm tra
  "ví đã được cộng chưa", phải nhắn hỏi.
- `GET /live/wallet` trả `low_balance` (`parent_api.py:1008`, so với ngưỡng trong DB) —
  `live.js:62-64` chỉ đọc `balance_vnd` và `live_available`, **bỏ qua `low_balance`**. Cảnh báo
  chỉ hiện khi ví **đã về 0** (`live.js:103`), tức là khi bé đã bị chặn giữa buổi học.

### 4.5 Dữ liệu báo cáo backend trả nhưng UI vứt đi

| Trường backend trả | Nguồn | UI |
|---|---|---|
| `level_info.total_xp`, `badge` | `progress/{subject}` — §9 nghiệp vụ ghi rõ "level/XP/streak/badge" | ❌ chỉ hiện level + streak |
| `word_bank.summary.favorite_words` | `parent_crud.py:381` | ❌ |
| `misconceptions[].example`, `.last_seen_at` | `parent_crud.py:404` | ❌ chỉ hiện `error_type` + `count` (`report.js:399-404`) |
| `skill_mastery[].attempt_count`, `.next_review_at` | `parent_crud.py:508-511` | ❌ chỉ hiện band Tốt/Khá/Cần luyện |
| `recent_attempts[].score`, `.student_answer`, `.expected_answer`, `.misconception` | `parent_crud.py:355-357` | ❌ tab Lịch sử tính `row.score` (`report.js:481`) rồi **không render** |
| `child.preferences` | `parent_crud.py:472` | ❌ (xem §3.4) |

Riêng `student_answer` / `expected_answer` là thứ ba mẹ hỏi nhiều nhất — *"con trả lời gì mà sai?"*
— dữ liệu có sẵn trong response, chỉ thiếu chỗ hiển thị.

### 4.6 Trò chuyện thử: 4 lý do đóng phiên gộp thành 1 câu

`web_test_chat.py` đóng WS với mã phân biệt rõ: `4404` (chưa bật `WEB_TEST_CHAT_ENABLED`),
`4401` (JWT hỏng/hết hạn), `4403` (không sở hữu bé), **`4409` (robot thật đang online — dòng 138)**,
`1011` (DB chưa sẵn sàng).

`testChat.js:116-122` bỏ qua `event.code` và `event.reason`, luôn in đúng một câu:
*"Phiên đã đóng. Quay lại rồi mở lại trang để nối lại."* Ba mẹ không biết mình cần **tắt robot thật**
hay **đăng nhập lại**.

---

## 5. Lỗi thời / nợ kỹ thuật

### 5.1 `overviewFallback.js` — 219 dòng di sản với thông điệp sai sự thật

Toàn bộ file dựng lại overview từ `progress` + `teaching-config` khi `GET /overview` trả **404**,
và bơm ra cho ba mẹ:

- `overviewFallback.js:36` — alert `"Backend hiện tại chưa hỗ trợ tổng quan mới, app đang dùng dữ liệu báo cáo cơ bản."`
- `childMenu.js:108` — `"Backend hiện tại chưa hỗ trợ tổng quan mới. Ba mẹ vẫn xem được báo cáo... trong lúc chờ backend mới được triển khai."`

Endpoint `/overview` **đã tồn tại và là đường chính** (`parent_api.py:541`, `parent_crud.py:427`).
Nhánh 404 giờ chỉ xảy ra khi routing hỏng. Nếu nó chạy, ba mẹ đọc được một câu nói về "backend mới
chờ triển khai" — vô nghĩa với người dùng cuối và sai với hiện trạng. Đồng thời nó **luôn chèn một
alert severity=medium** vào chuông thông báo, đẩy cảnh báo học tập thật xuống dưới.

### 5.2 Kiến trúc render: `innerHTML` toàn trang, không cache, không huỷ request

- Mọi màn đều `appElement.innerHTML = ...` rồi gắn lại listener. Không component, không diff →
  mất focus, mất vị trí cuộn, mất trạng thái form ở mỗi lần điều hướng.
- **Tab Báo cáo tải lại 6 request mỗi lần bấm tab.** `report.js:19-25` gọi `Promise.all` gồm
  `getReport` (bên trong là **2** request: english + math), `getPronunciationReport`,
  `getVocabularyReport`, `getChildLessons`, `getMathRoadmap`. Bấm qua 4 tab = **24 request**,
  trong khi dữ liệu giống hệt nhau — 4 tab chỉ khác cách hiển thị. Không có cache như
  `state.overviewCache` bên dashboard.
- **Không có `AbortController` / timeout ở bất kỳ đâu** (`api.js:62` `fetch` trần). Backend treo
  = loader quay vô hạn, không thông báo, không huỷ được.
- Không retry, không phân biệt "mất mạng" với "server lỗi".

### 5.3 `bindRoot()` của Lộ trình rò listener sang trang khác

`curriculum.js:270` — `const root = document.getElementById('curriculumRoot') || appElement;`

Nhánh lỗi (`curriculum.js:74-85`) **không render `#curriculumRoot`** → listener gắn vào `appElement`,
là div `#app` **tồn tại vĩnh viễn**. Router chỉ thay `innerHTML` chứ không thay `#app` → handler
`onClick` của Lộ trình vẫn sống trên mọi trang sau đó.

Va chạm thật: `live.js:80` và `live.js:172` dùng `data-action="back"` / `data-action="save"`,
`mathRoadmap.js:70` dùng `data-action="back"` — trùng đúng bộ selector `[data-action]` mà
`curriculum.js:295` bắt. Sau một lần Lộ trình lỗi, bấm "Trở lại" ở trang Live sẽ chạy **hai**
handler điều hướng. Nếu `state.currentChild` đã null → `curriculum.js:298` ném lỗi.

### 5.4 Hộp thoại `alert` / `confirm` / `prompt` gốc trình duyệt

10 lần dùng: `curriculum.js` (4), `privacy.js` (4), `dashboard.js` (2).

- `dashboard.js:359` dùng **`prompt()`** để bắt gõ lại tên bé khi xoá — `prompt()` bị chặn trong
  iframe sandbox, bị nhiều trình duyệt hạ cấp, không style được, không dịch được, không a11y.
- `curriculum.js:447` — `window.alert(error.message)` là **kênh báo lỗi duy nhất** của cả màn
  Lộ trình, trong khi phần còn lại của app dùng `showToast` (`utils.js:34`). Hai ngôn ngữ UI
  trong cùng một app.

### 5.5 Nhãn cấp độ nói hai kiểu ở hai màn

`config.js:9-14` khai *"nhãn thân thiện ĐỒNG BỘ với Lộ trình/Báo cáo (Vỡ lòng/Cơ bản/Khá)"*:

```js
{ value: 'beginner', label: 'Vỡ lòng' }, { value: 'elementary', label: 'Cơ bản' }, ...
```

Nhưng `utils.js:79-90` `formatLevel()` — hàm mà Dashboard, Báo cáo, Không gian học tập đều dùng:

```js
beginner: 'Mới bắt đầu',  elementary: 'Sơ cấp',  intermediate: 'Trung cấp',
pre_a1:   'Vỡ lòng',      a1:         'Cơ bản',  a2:           'Khá',
```

Cùng một bé, cùng giá trị `beginner`: Cấu hình hiện **"Vỡ lòng"**, Dashboard hiện **"Mới bắt đầu"**.
Chú thích trong `config.js` tưởng đã đồng bộ nhưng `utils.js` chưa được sửa theo.

### 5.6 Hướng dẫn sử dụng thiếu 2 tab đang chạy

`childMenu.js:47-57` render **9 tab**. `guide.js` mô tả **7**: thiếu **"Trò chuyện thử"** và
**"Gói Live"** — đúng hai tính năng mới nhất và khó hiểu nhất (một cái cần tắt robot thật, một cái
tiêu tiền). File nguồn `docs/huong_dan_phu_huynh.md` cần rà cùng.

### 5.7 Hạ tầng dự án

- `package.json` **13 dòng, devDependency duy nhất là `vite`**: không lint, không formatter,
  không test runner. **0 file test** trong repo.
- Không có CI (`.github/` không tồn tại) → không ai chặn được hồi quy như §2.1/§2.3.
- `.gitignore:17` ignore **`.env.example`** — file lẽ ra phải commit làm mẫu cấu hình. Người mới
  clone không biết cần biến gì (`VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_FACEBOOK_APP_ID`).
- 5 file `*.log` runtime nằm ở thư mục gốc repo (`frontend_runtime.err.log`, `frontend_ui_check.*`)
  — được gitignore nhưng vẫn là rác thư mục làm việc.
- `index.html` 19 dòng: **không favicon, không `<meta name="description">`, không og/twitter card,
  không `manifest.json`, không apple-touch-icon, không `<noscript>`**. Một SPA cho phụ huynh chia
  sẻ link cho nhau mà không có preview và không có icon trên màn hình chính điện thoại.
- `js/main.js` chờ `DOMContentLoaded` nhưng `<script type="module">` vốn đã defer → thừa, và có
  race nếu module nạp sau khi event đã bắn.

---

## 6. Khả năng tiếp cận & mobile

- 🔴 `index.html:5` — `maximum-scale=1.0, user-scalable=no` **cấm phóng to bằng ngón tay**.
  Vi phạm WCAG 2.2 SC 1.4.4 (Resize Text), và đây là app cho **phụ huynh**, nhóm có tỉ lệ viễn thị
  cao. Mẫu code này đã bị coi là lỗi thời từ lâu; iOS Safari còn cố tình bỏ qua nó.
- 🟠 Form đăng nhập/đăng ký **không có `<label>` nào** (`auth.js:313-331`) — chỉ `placeholder`.
  Screen reader đọc ô trống; placeholder biến mất khi gõ. Các form khác (`account.js`,
  `dashboard.js`, `config.js`) thì có label đầy đủ → không nhất quán.
- 🟠 Ô email/mật khẩu đăng nhập thiếu `autocomplete="username" / "current-password"` (trang
  `account.js:66,70` thì có) → trình quản lý mật khẩu không nhận diện.
- 🟠 SPA thay `innerHTML` nhưng **không quản lý focus và không thông báo đổi trang** (không
  `aria-live` cho vùng route, không đưa focus vào `<h1>`). Người dùng bàn phím/screen reader không
  biết trang đã đổi.
- 🟡 `notiBtn` (`dashboard.js:120`) toggle dropdown mà **không có `aria-expanded`/`aria-controls`**,
  không đóng khi bấm ra ngoài, không đóng bằng `Esc`.
- 🟡 Chỉ **4** khai báo `:focus`/`:focus-visible` trong 2.452 dòng CSS → phần lớn nút không có
  vòng focus rõ ràng.
- 🟡 Biểu đồ Chart.js (`report.js:434`) **không có `aria-label` / bảng số liệu thay thế** — dữ liệu
  tiến bộ của bé chỉ tồn tại dưới dạng hình.
- ✅ Điểm tốt: 3 breakpoint responsive (960/640/620px), `@media (prefers-reduced-motion: reduce)`
  (`styles.css:2445`), `aria-live="polite"` trên chat log (`testChat.js:61`).
- ❌ Không có `prefers-color-scheme` → không có chế độ tối.

---

## 7. Những chỗ frontend đang làm tốt (giữ nguyên khi refactor)

1. **Chống XSS kỷ luật.** `escapeHtml` (`utils.js:64`) được áp gần như 100% chỗ nội suy dữ liệu
   người dùng/server vào template. Rà toàn bộ không thấy lỗ hổng rõ ràng.
2. **Cô lập lỗi từng nguồn.** `privacy.js:32`, `live.js:56`, `report.js:19` đều `Promise.all` +
   `.catch(() => fallback)` cho nguồn phụ → hỏng một API không làm trắng cả trang.
3. **Xử lý `0` vs `null` đúng chỗ nhạy cảm.** `live.js:68-71` phân biệt `daily_cap = 0`
   ("cấm tiêu hôm nay") với `null` ("không giới hạn"), và không dùng `?? 0` cho
   `spent_today_unknown` — khớp đúng ý đồ backend (`parent_api.py:1068-1081`). Chú thích giải
   thích *tại sao*, không phải *cái gì*.
4. **Không có nút nạp tiền ở phía ba mẹ** (`live.js:9-10`) — đúng ranh giới quyền hạn backend
   (`_require_admin`, `parent_api.py:960`).
5. **Tải song song + vẽ shell trước.** `dashboard.js:16-24` vẽ khung ngay sau 1 query rồi lấp từng
   thẻ — cảm giác nhanh hơn hẳn tải tuần tự.
6. **Nhãn thân thiện gom một nguồn** (`utils.js:73-155`) đúng chủ trương §9 báo cáo nghiệp vụ:
   backend trả số thô, frontend map nhãn.
7. **Dọn tài nguyên phiên Trò chuyện thử** (`testChat.js:346-368`) — đóng WS + mic + audio khi rời
   trang, không để phiên mồ côi.

---

## 8. Đề xuất thứ tự xử lý

### P0 — làm trước khi cho người thật dùng (3 việc, ~nửa ngày)
1. **§2.1** Thêm option `friendly` ("Thân thiện") vào `<select id="personality">`; rà luôn mọi
   `<select>` khác có phủ hết default trong `docker/init.sql` chưa.
2. **§3.1** Xoá credential demo khỏi `auth.js:319,322`; đổi mật khẩu tài khoản `bome1@gmail.com`
   trên Neon.
3. **§2.3** Viết lại `live.js` theo bộ class chuẩn (`surface` / `btn btn-primary` / `form-group`),
   hoặc bổ sung CSS cho bộ class hiện có — chọn một, đừng để hai từ vựng.

### P1 — trong đợt tới
4. **§2.2** Thêm `RequestValidationError` handler ở backend trả `detail` là **chuỗi tiếng Việt**;
   frontend thêm hàm `readError(data)` phòng khi vẫn nhận mảng. Đồng bộ `min`/`max`/`minlength`
   ba chỗ ở §2.2.
5. **§2.4** Phân biệt "đang tải" / "tải xong" / "lỗi" bằng 3 trạng thái tường minh thay vì
   `key in cache`; thẻ lỗi phải nói *"chưa lấy được số liệu"*, không được hiện `0`.
6. **§2.5** Backend trả `sanitized: true` khi thay `***`; frontend cảnh báo trước khi rời trang.
7. **§4.1** Bổ sung sắp xếp lại bài (`position`) + hiển thị `status = active` ("Bé đang ở đây")
   cho Lộ trình Anh, cho ngang bằng Lộ trình Toán.
8. **§4.3** Gọi `renderNextLessonPanel` — code đã viết sẵn, chỉ thiếu một dòng.
9. **§3.4** Hoặc bổ sung xem/xoá `users.preferences`, hoặc sửa câu chữ trên trang Quyền riêng tư
   cho đúng phạm vi thật.
10. **§4.4** Hiện lịch sử nạp (`getLiveTopups`) + cảnh báo `low_balance`.

### P2 — nợ kỹ thuật, làm dần
11. **§5.1** Gỡ `overviewFallback.js` (hoặc ít nhất bỏ 2 câu nói về "backend mới").
12. **§5.2** Cache dữ liệu Báo cáo giữa 4 tab; thêm `AbortController` + timeout vào `api.request`.
13. **§5.5** Thống nhất `formatLevel` với `config.js`.
14. **§3.3** Chuyển lucide + chart.js sang `npm install` bundle qua Vite (đã có sẵn Vite); nếu vẫn
    giữ CDN thì pin version + SRI. Thêm `headers` CSP vào `vercel.json`; bỏ `onclick` inline ở
    `dashboard.js:32`.
15. **§6** Bỏ `user-scalable=no`; thêm `<label>` + `autocomplete` cho form đăng nhập; quản lý focus
    khi đổi route.
16. **§5.7** Thêm ESLint + Vitest + một workflow CI tối thiểu; bỏ `.env.example` khỏi `.gitignore`;
    bổ sung favicon + meta description + manifest.
17. **§5.6** Cập nhật `guide.js` + `docs/huong_dan_phu_huynh.md` cho 2 tab còn thiếu.

---

## 9. Ghi chú cho lần rà sau

- Chưa kiểm được **hiển thị thật trên trình duyệt** (chưa chạy `npm run dev` + chụp màn). Kết luận
  §2.3 dựa trên đối chiếu tĩnh class ↔ `styles.css`; nên xác nhận bằng mắt trước khi sửa.
- Chưa đo hiệu năng thật (bundle size, LCP). Con số "24 request cho 4 tab" là đếm từ code, chưa đo
  bằng DevTools.
- `docs/huong_dan_phu_huynh.md` chưa được rà trong đợt này.
- `styles.css` 2.452 dòng chưa rà trùng lặp/rule chết sau các đợt đổi màn.
- Không rà `.idea/` và `.vercel/` (cấu hình IDE/deploy, ngoài phạm vi).
