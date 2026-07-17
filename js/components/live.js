// Trang GÓI LIVE (cao cấp, trả theo mức dùng) cho ba mẹ.
// Mẫu bắt chước: privacy.js (bật/tắt một tính năng theo từng bé + tải nhiều nguồn).
//
// Ba việc ba mẹ làm ở đây: xem ví còn bao nhiêu · bật/tắt Live cho từng bé (kèm trần
// chi tiêu ngày) · xem tiền đã đi đâu.
//
// ⚠️ Trang này CHỈ HIỂN THỊ. Mọi việc chặn đều do backend quyết (live_billing.check_gate).
//    Không bao giờ coi trạng thái ở đây là hàng rào bảo mật — người dùng sửa được DOM.
// ⚠️ KHÔNG có nút nạp tiền ở đây: nạp là thao tác admin (POST /admin/live/topup, cần
//    token riêng). Nếu ba mẹ tự nạp được thì họ tự cộng tiền vô hạn cho mình.
import { api } from '../api.js';
import { navigateTo, paths } from '../navigation.js';
import { state } from '../state.js';
import { appElement } from './auth.js';
import { escapeHtml, refreshIcons, showToast } from '../utils.js';

// Mức trần chi tiêu ngày (đồng). Ba giá trị có nghĩa KHÁC NHAU:
//   ''  -> null = không giới hạn riêng (vẫn bị chặn bởi số dư ví chung)
//   '0' -> 0    = CẤM tiêu hôm nay (khác hẳn null — đừng gộp bằng truthiness)
//   >0  -> trần
const DAILY_CAP_OPTIONS = [
    { value: '', label: 'Không giới hạn riêng' },
    { value: '0', label: 'Hôm nay không cho dùng (0đ)' },
    { value: '5000', label: '5.000đ/ngày' },
    { value: '10000', label: '10.000đ/ngày' },
    { value: '20000', label: '20.000đ/ngày' },
    { value: '50000', label: '50.000đ/ngày' },
];

function formatVnd(value) {
    const n = Number(value || 0);
    return n.toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + 'đ';
}

function formatDateTime(value) {
    if (!value) return '';
    try {
        return new Date(value).toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        });
    } catch {
        return '';
    }
}

export async function renderLive() {
    if (!state.currentChild) {
        navigateTo(paths.dashboard(), { replace: true });
        return;
    }
    const childId = state.currentChild.user_id;
    const childName = state.currentChild.full_name || 'bé';
    appElement.innerHTML = `<div class="loader"></div><p class="text-center">Đang tải gói Live...</p>`;

    // Mỗi nguồn tự chịu lỗi — hỏng một cái không làm trắng cả trang (mẫu: privacy.js).
    const [wallet, access, usage] = await Promise.all([
        api.getLiveWallet().catch(() => null),
        api.getChildLiveAccess(childId).catch(() => null),
        api.getLiveUsage().catch(() => []),
    ]);

    const balanceVnd = wallet?.balance_vnd ?? 0;
    const hasBalance = balanceVnd > 0;
    const liveAvailable = wallet?.live_available ?? false;
    const enabled = access?.enabled ?? false;
    // Backend trả spent_today_unknown=true khi không đo được (mất DB) — hiển thị
    // "chưa đo được" thay vì một con số. KHÔNG dùng `?? 0`: sẽ nói dối là bé chưa tiêu.
    const spendUnknown = access?.spent_today_unknown === true;
    const spentToday = access?.spent_today_vnd;
    // `?? null` chứ không `|| null`: cap = 0 là giá trị THẬT ("cấm tiêu hôm nay").
    const capVnd = access?.daily_cap_vnd ?? null;

    // Chỉ hiện lượt tiêu của ĐÚNG bé này (API trả toàn bộ ví của ba mẹ, gồm cả các con khác).
    const childUsage = (usage || []).filter((u) => String(u.user_id) === String(childId));

    appElement.innerHTML = `
        <main class="page-shell narrow">
            <header class="app-header simple">
                <div>
                    <button class="btn-icon" data-action="back" aria-label="Quay lại">
                        <i data-lucide="arrow-left"></i>
                    </button>
                    <h1>Gói Live — ${escapeHtml(childName)}</h1>
                </div>
            </header>

            ${!liveAvailable ? `
                <section class="card">
                    <p class="muted">
                        <i data-lucide="info"></i>
                        Gói Live đang được chuẩn bị, chưa mở cho tài khoản của bạn.
                    </p>
                </section>
            ` : ''}

            <section class="card">
                <h2>Ví Live</h2>
                <p class="big-number ${hasBalance ? '' : 'text-danger'}">${formatVnd(balanceVnd)}</p>
                <p class="muted">
                    Số dư dùng chung cho tất cả các con. Robot chỉ trừ tiền khi bé
                    thật sự nói chuyện ở chế độ Live — nói bao nhiêu trả bấy nhiêu.
                </p>
                ${!hasBalance ? `
                    <p class="text-danger">
                        <i data-lucide="alert-circle"></i>
                        Ví đã hết tiền — bé không dùng được Live cho tới khi nạp thêm.
                    </p>
                ` : ''}
                <p class="muted small">
                    Nạp tiền: chuyển khoản rồi nhắn cho Sonic, ví sẽ được cộng trong ngày.
                </p>
            </section>

            <section class="card">
                <h2>Bật Live cho ${escapeHtml(childName)}</h2>
                <label class="switch-row">
                    <input type="checkbox" id="live-enabled" ${enabled ? 'checked' : ''}>
                    <span>Cho bé dùng chế độ Live</span>
                </label>
                <p class="muted small">
                    Tắt là chặn ngay lập tức, kể cả ví còn tiền.
                    Bật rồi vẫn cần ví còn tiền thì bé mới dùng được.
                </p>

                <label for="live-daily-cap">Trần chi tiêu mỗi ngày cho bé</label>
                <select id="live-daily-cap">
                    ${DAILY_CAP_OPTIONS.map((o) => `
                        <option value="${o.value}" ${String(capVnd ?? '') === o.value ? 'selected' : ''}>
                            ${escapeHtml(o.label)}
                        </option>
                    `).join('')}
                </select>
                <p class="muted small">
                    Hôm nay bé đã dùng:
                    <strong>${spendUnknown ? 'chưa đo được' : formatVnd(spentToday)}</strong>
                    ${capVnd !== null ? ` / ${formatVnd(capVnd)}` : ''}
                </p>
                ${capVnd === 0 ? `
                    <p class="muted small">
                        <i data-lucide="ban"></i>
                        Đang đặt <strong>0đ/ngày</strong> — bé không dùng Live được hôm nay.
                    </p>
                ` : ''}

                <button class="btn-primary" data-action="save">Lưu</button>
            </section>

            <section class="card">
                <h2>Tiền đã đi đâu</h2>
                ${childUsage.length === 0 ? `
                    <p class="muted">${escapeHtml(childName)} chưa dùng Live lần nào.</p>
                ` : `
                    <ul class="list-plain">
                        ${childUsage.slice(0, 20).map((u) => `
                            <li>
                                <span>${escapeHtml(formatDateTime(u.created_at))}</span>
                                <strong>${formatVnd(u.cost_vnd)}</strong>
                            </li>
                        `).join('')}
                    </ul>
                `}
            </section>
        </main>
    `;

    refreshIcons();

    appElement.querySelector('[data-action="back"]')?.addEventListener('click', () => {
        navigateTo(paths.child(childId));
    });

    appElement.querySelector('[data-action="save"]')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const isEnabled = appElement.querySelector('#live-enabled').checked;
        const capRaw = appElement.querySelector('#live-daily-cap').value;

        btn.disabled = true;
        btn.textContent = 'Đang lưu...';
        try {
            await api.setChildLiveAccess(childId, {
                // capRaw === '' -> null (không giới hạn); '0' -> 0 (cấm hôm nay).
                // `capRaw ? ... : null` sẽ biến '0' thành null = mở khóa. Đừng dùng.
                daily_cap_vnd: capRaw === '' ? null : Number(capRaw),
                enabled: isEnabled,
            });
            showToast(isEnabled ? 'Đã bật gói Live cho bé.' : 'Đã tắt gói Live cho bé.');
            await renderLive();
        } catch (err) {
            showToast('Không lưu được, thử lại giúp mình nhé.', 'error');
            btn.disabled = false;
            btn.textContent = 'Lưu';
        }
    });
}
