// Trang GÓI LIVE (cao cấp, trả theo mức dùng) cho ba mẹ.
//
// Ba việc ba mẹ làm ở đây: xem ví còn bao nhiêu · bật/tắt Live cho từng bé (kèm trần
// chi tiêu ngày) · xem tiền đã đi đâu và đã nạp những gì.
//
// ⚠️ Trang này CHỈ HIỂN THỊ. Mọi việc chặn đều do backend quyết (live_billing.check_gate).
//    Không bao giờ coi trạng thái ở đây là hàng rào bảo mật — người dùng sửa được DOM.
// ⚠️ KHÔNG có nút nạp tiền ở đây: nạp là thao tác admin (POST /admin/live/topup, cần
//    token riêng). Nếu ba mẹ tự nạp được thì họ tự cộng tiền vô hạn cho mình.
//
// Markup dùng ĐÚNG bộ class của app (surface / btn btn-* / form-group / section-head).
// Bản trước viết bằng một bộ class riêng (.card, .btn-icon, .switch-row, .list-plain,
// .big-number, .text-danger) mà styles.css KHÔNG hề có, nên trang tính tiền render ra
// như HTML thô. js/components/live.test.js đối chiếu từng class với styles.css để
// chuyện đó không lặp lại.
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

export function formatVnd(value) {
    const n = Number(value || 0);
    return n.toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + 'đ';
}

export function formatDateTime(value) {
    if (!value) return '';
    try {
        return new Date(value).toLocaleString('vi-VN', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        });
    } catch {
        return '';
    }
}

// `cap` 0 là giá trị THẬT. Dùng `?? ''` chứ không `|| ''`: `0 || ''` ra rỗng =
// mở khoá cho bé tiêu, ngược hẳn ý ba mẹ.
export function capToSelectValue(capVnd) {
    return capVnd === null || capVnd === undefined ? '' : String(capVnd);
}

// Chiều ngược lại, cùng một cái bẫy: `raw ? Number(raw) : null` biến '0' thành null.
export function selectValueToCap(raw) {
    return raw === '' || raw === null || raw === undefined ? null : Number(raw);
}

// API trả TOÀN BỘ lượt tiêu của ví ba mẹ (gồm cả các con khác) — lọc về đúng bé này.
export function usageForChild(usage, childId) {
    return (usage || []).filter(item => String(item.user_id) === String(childId));
}

/** Gom dữ liệu 4 nguồn thành trạng thái hiển thị (hàm THUẦN, để test được). */
export function buildLiveView({ wallet, access, usage, topups, childId, childName }) {
    const balanceVnd = wallet?.balance_vnd ?? 0;
    return {
        childId,
        childName: childName || 'bé',
        liveAvailable: wallet?.live_available ?? false,
        balanceVnd,
        hasBalance: balanceVnd > 0,
        // Backend tự so với ngưỡng trong DB (parent_api.py:1008). Trước đây trường này
        // bị bỏ qua nên ba mẹ chỉ biết khi ví ĐÃ về 0 — tức lúc bé bị chặn giữa buổi học.
        lowBalance: wallet?.low_balance === true,
        enabled: access?.enabled ?? false,
        // `?? null` chứ không `|| null`: cap = 0 là giá trị THẬT.
        capVnd: access?.daily_cap_vnd ?? null,
        // Backend trả cờ này khi không đo được (mất DB). KHÔNG dùng `?? 0` — sẽ nói dối
        // là bé chưa tiêu đồng nào.
        spentUnknown: access?.spent_today_unknown === true,
        spentTodayVnd: access?.spent_today_vnd,
        childUsage: usageForChild(usage, childId),
        topups: topups || [],
    };
}

export function renderLivePage(view) {
    const capSelected = capToSelectValue(view.capVnd);
    return `
        <main class="page-shell narrow">
            <header class="app-header simple">
                <div>
                    <p class="eyebrow">Gói Live</p>
                    <h1>${escapeHtml(view.childName)}</h1>
                </div>
                <button class="btn btn-outline btn-inline" data-action="back" type="button">
                    <i data-lucide="arrow-left"></i>
                    <span>Trở lại</span>
                </button>
            </header>

            ${view.liveAvailable ? '' : `
                <section class="surface">
                    <p class="muted compact">Gói Live đang được chuẩn bị, chưa mở cho tài khoản của bạn.</p>
                </section>
            `}

            <section class="surface">
                <div class="section-head compact-head">
                    <div>
                        <p class="eyebrow">Ví Live</p>
                        <h2>Số dư dùng chung</h2>
                    </div>
                    <span class="status-chip ${view.hasBalance && !view.lowBalance ? 'ok' : 'warning'}">
                        <i data-lucide="${view.hasBalance && !view.lowBalance ? 'wallet' : 'triangle-alert'}"></i>
                        <span>${view.hasBalance ? 'Còn tiền' : 'Hết tiền'}</span>
                    </span>
                </div>
                <div class="usage-line">
                    <div>
                        <span class="metric-value">${formatVnd(view.balanceVnd)}</span>
                        <span class="metric-label">số dư hiện tại</span>
                    </div>
                </div>
                <p class="privacy-note">Số dư dùng chung cho tất cả các con. Robot chỉ trừ tiền khi bé
                thật sự nói chuyện ở chế độ Live — nói bao nhiêu trả bấy nhiêu.</p>
                ${view.hasBalance ? '' : `
                    <p class="muted compact">Ví đã hết tiền — bé không dùng được Live cho tới khi nạp thêm.</p>
                `}
                ${view.lowBalance && view.hasBalance ? `
                    <p class="muted compact">Số dư <strong>sắp hết</strong> — nạp thêm trước khi bé đang học bị dừng giữa chừng.</p>
                ` : ''}
                <p class="privacy-fineprint">Nạp tiền: chuyển khoản rồi nhắn cho Sonic, ví sẽ được cộng trong ngày.</p>
            </section>

            <section class="surface">
                <div class="section-head compact-head">
                    <div>
                        <p class="eyebrow">Cho phép</p>
                        <h2>Bật Live cho ${escapeHtml(view.childName)}</h2>
                    </div>
                </div>
                <label class="toggle-label">
                    <span>Cho bé dùng chế độ Live</span>
                    <input type="checkbox" id="live-enabled" ${view.enabled ? 'checked' : ''}>
                </label>
                <p class="muted compact">Tắt là chặn ngay lập tức, kể cả ví còn tiền.
                Bật rồi vẫn cần ví còn tiền thì bé mới dùng được.</p>

                <div class="form-group">
                    <label for="live-daily-cap">Trần chi tiêu mỗi ngày cho bé</label>
                    <select id="live-daily-cap">
                        ${DAILY_CAP_OPTIONS.map(option => `
                            <option value="${option.value}" ${capSelected === option.value ? 'selected' : ''}>${escapeHtml(option.label)}</option>
                        `).join('')}
                    </select>
                </div>
                <p class="muted compact">Hôm nay bé đã dùng:
                    <strong>${view.spentUnknown ? 'chưa đo được' : formatVnd(view.spentTodayVnd)}</strong>${
                        view.capVnd === null ? '' : ` / ${formatVnd(view.capVnd)}`
                    }</p>
                ${view.capVnd === 0 ? `
                    <p class="muted compact">Đang đặt <strong>0đ</strong> mỗi ngày — bé không dùng Live được hôm nay.</p>
                ` : ''}

                <button class="btn btn-primary" data-action="save" type="button">
                    <i data-lucide="save"></i>
                    <span>Lưu</span>
                </button>
            </section>

            <section class="surface">
                <div class="section-head compact-head">
                    <div>
                        <p class="eyebrow">Chi tiêu</p>
                        <h2>Tiền đã đi đâu</h2>
                    </div>
                </div>
                ${view.childUsage.length ? `
                    <div class="history-list">
                        ${view.childUsage.slice(0, 20).map(item => `
                            <div class="history-row">
                                <div><strong>Lượt nói chuyện Live</strong>
                                <p class="muted compact">${escapeHtml(formatDateTime(item.created_at))}</p></div>
                                <div class="history-score"><strong>${formatVnd(item.cost_vnd)}</strong></div>
                            </div>
                        `).join('')}
                    </div>
                ` : `<p class="muted compact">${escapeHtml(view.childName)} chưa dùng Live lần nào.</p>`}
            </section>

            <section class="surface">
                <div class="section-head compact-head">
                    <div>
                        <p class="eyebrow">Nạp tiền</p>
                        <h2>Lịch sử nạp</h2>
                    </div>
                </div>
                ${view.topups.length ? `
                    <div class="history-list">
                        ${view.topups.slice(0, 20).map(item => `
                            <div class="history-row">
                                <div><strong>${escapeHtml(item.method === 'promo' ? 'Sonic tặng' : 'Nạp thủ công')}</strong>
                                <p class="muted compact">${escapeHtml(formatDateTime(item.created_at))}</p></div>
                                <div class="history-score"><strong>${formatVnd(item.amount_vnd)}</strong></div>
                            </div>
                        `).join('')}
                    </div>
                ` : `<p class="muted compact">Chưa có lần nạp nào. Sau khi chuyển khoản, ví sẽ được cộng trong ngày và hiện ở đây.</p>`}
            </section>
        </main>
    `;
}

export async function renderLive() {
    if (!state.currentChild) {
        navigateTo(paths.dashboard(), { replace: true });
        return;
    }
    const childId = state.currentChild.user_id;
    appElement.innerHTML = `<div class="loader"></div><p class="text-center">Đang tải gói Live...</p>`;

    // Mỗi nguồn tự chịu lỗi — hỏng một cái không làm trắng cả trang (mẫu: privacy.js).
    const [wallet, access, usage, topups] = await Promise.all([
        api.getLiveWallet().catch(() => null),
        api.getChildLiveAccess(childId).catch(() => null),
        api.getLiveUsage().catch(() => []),
        api.getLiveTopups().catch(() => []),
    ]);

    appElement.innerHTML = renderLivePage(buildLiveView({
        wallet, access, usage, topups,
        childId, childName: state.currentChild.full_name,
    }));
    refreshIcons();

    appElement.querySelector('[data-action="back"]')?.addEventListener('click', () => {
        navigateTo(paths.child(childId));
    });

    appElement.querySelector('[data-action="save"]')?.addEventListener('click', async (event) => {
        const button = event.currentTarget;
        const isEnabled = appElement.querySelector('#live-enabled').checked;
        const capRaw = appElement.querySelector('#live-daily-cap').value;

        button.disabled = true;
        button.innerHTML = '<i data-lucide="loader-circle"></i><span>Đang lưu...</span>';
        refreshIcons();
        try {
            await api.setChildLiveAccess(childId, {
                daily_cap_vnd: selectValueToCap(capRaw),
                enabled: isEnabled,
            });
            showToast(isEnabled ? 'Đã bật gói Live cho bé.' : 'Đã tắt gói Live cho bé.');
            await renderLive();
        } catch (error) {
            showToast(error.message || 'Không lưu được, thử lại giúp mình nhé.', 'error');
            button.disabled = false;
            button.innerHTML = '<i data-lucide="save"></i><span>Lưu</span>';
            refreshIcons();
        }
    });
}
