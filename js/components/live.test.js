import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    formatVnd,
    capToSelectValue,
    selectValueToCap,
    usageForChild,
    buildLiveView,
    renderLivePage,
} from './live.js';

// ===========================================================================
// RED Phase 2 — §2.3 + §4.4.
//
// §2.3 live.js duoc viet bang MOT BO CLASS KHAC han phan con lai cua app:
//      .card .btn-icon .switch-row .list-plain .big-number .text-danger — khong
//      cai nao ton tai trong styles.css; va class="btn-primary" thieu "btn" nen
//      chi co mau, khong co padding/bo goc (.btn:192 moi giu phan do).
//      Trang CHAM TIEN cua ba me dang render nhu HTML tho.
//
// §4.4 GET /live/topups co endpoint (parent_api.py:1035) va co client
//      api.getLiveTopups() (api.js) nhung KHONG NOI NAO GOI -> ba me chuyen khoan
//      xong khong tu kiem tra duoc "vi da duoc cong chua".
//      GET /live/wallet tra low_balance (parent_api.py:1008) nhung live.js bo qua
//      -> chi canh bao khi vi DA ve 0, tuc la luc be da bi chan giua buoi hoc.
// ===========================================================================

// Vitest chay voi cwd = goc du an. Khong dung import.meta.url: qua transform cua
// Vite no khong con la URL scheme "file:" nen fileURLToPath nem loi.
const STYLESHEET = readFileSync(join(process.cwd(), 'styles.css'), 'utf8');

/** Moi class xuat hien trong mot doan HTML. */
function classesIn(html) {
    const found = new Set();
    for (const match of html.matchAll(/class="([^"]+)"/g)) {
        for (const name of match[1].trim().split(/\s+/)) {
            if (name) found.add(name);
        }
    }
    return [...found];
}

const WALLET = { balance_vnd: 50000, live_available: true, low_balance: false, currency: 'VND' };
const ACCESS = {
    enabled: true, daily_cap_vnd: 10000, spent_today_vnd: 2000, spent_today_unknown: false,
};
const USAGE = [
    { usage_id: 'u1', user_id: 'be-1', cost_vnd: 1200, created_at: '2026-07-27T10:00:00+07:00' },
    { usage_id: 'u2', user_id: 'be-2', cost_vnd: 900, created_at: '2026-07-27T11:00:00+07:00' },
];
const TOPUPS = [
    { topup_id: 't1', amount_vnd: 100000, method: 'manual', created_at: '2026-07-20T09:00:00+07:00' },
];

function view(overrides = {}) {
    return buildLiveView({
        wallet: WALLET, access: ACCESS, usage: USAGE, topups: TOPUPS,
        childId: 'be-1', childName: 'Bảo An', ...overrides,
    });
}

// ---------------------------------------------------------------------------
// §2.3 — hop dong CSS. Day chinh la phep kiem le ra phai co tu dau.
// ---------------------------------------------------------------------------
describe('renderLivePage — mọi class phải tồn tại thật trong styles.css', () => {
    it('không dùng class nào không có trong bảng kiểu', () => {
        const html = renderLivePage(view());
        const missing = classesIn(html).filter(name => !STYLESHEET.includes(`.${name}`));
        expect(missing).toEqual([]);
    });

    it('nút bấm luôn kèm class nền "btn" (chỉ btn-primary thì mất padding/bo góc)', () => {
        const html = renderLivePage(view());
        for (const match of html.matchAll(/class="([^"]*\bbtn-(?:primary|outline|ghost)\b[^"]*)"/g)) {
            expect(match[1].split(/\s+/)).toContain('btn');
        }
    });

    it('khối nội dung dùng "surface" như phần còn lại của app', () => {
        expect(renderLivePage(view())).toContain('surface');
    });
});

// ---------------------------------------------------------------------------
// §4.4 — lich su nap + canh bao som.
// ---------------------------------------------------------------------------
describe('Ví Live — lịch sử nạp và cảnh báo sắp hết tiền', () => {
    it('hiện lịch sử nạp khi ví đã có giao dịch (endpoint có sẵn, trước đây không ai gọi)', () => {
        const html = renderLivePage(view());
        expect(html).toContain('Lịch sử nạp');
        expect(html).toContain('100.000đ');
    });

    it('chưa nạp lần nào thì nói rõ, không để khoảng trống', () => {
        const html = renderLivePage(view({ topups: [] }));
        expect(html).toContain('Chưa có lần nạp nào');
    });

    it('low_balance = true thì cảnh báo NGAY, không đợi ví về 0', () => {
        const v = view({ wallet: { ...WALLET, balance_vnd: 3000, low_balance: true } });
        expect(v.lowBalance).toBe(true);
        expect(renderLivePage(v)).toContain('sắp hết');
    });

    it('ví còn nhiều tiền thì không doạ ba mẹ', () => {
        expect(view().lowBalance).toBe(false);
        expect(renderLivePage(view())).not.toContain('sắp hết');
    });

    it('ví về 0 vẫn cảnh báo như cũ', () => {
        const v = view({ wallet: { ...WALLET, balance_vnd: 0, low_balance: true } });
        expect(v.hasBalance).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// GIU NGUYEN hanh vi dung san (bao cao §7.3 da khen) — khoa lai bang test de
// dot viet lai markup khong lam vo.
// ---------------------------------------------------------------------------
describe('Trần chi tiêu — 0 và null là HAI nghĩa khác nhau', () => {
    it('null = không giới hạn riêng -> giá trị ô chọn là rỗng', () => {
        expect(capToSelectValue(null)).toBe('');
        expect(capToSelectValue(undefined)).toBe('');
    });

    it('0 = CẤM tiêu hôm nay, KHÔNG được gộp thành null', () => {
        expect(capToSelectValue(0)).toBe('0');
        expect(selectValueToCap('0')).toBe(0);
    });

    it('rỗng đọc ngược ra null chứ không phải 0', () => {
        expect(selectValueToCap('')).toBeNull();
    });

    it('đi vòng tròn không mất nghĩa', () => {
        for (const cap of [null, 0, 5000, 50000]) {
            expect(selectValueToCap(capToSelectValue(cap))).toBe(cap);
        }
    });

    it('đặt 0đ thì màn phải nói rõ bé không dùng được hôm nay', () => {
        const html = renderLivePage(view({ access: { ...ACCESS, daily_cap_vnd: 0 } }));
        expect(html).toContain('0đ');
    });
});

describe('spent_today_unknown — không được bịa số', () => {
    it('backend báo chưa đo được thì hiện "chưa đo được", không hiện 0đ', () => {
        const v = view({ access: { ...ACCESS, spent_today_unknown: true, spent_today_vnd: null } });
        expect(v.spentUnknown).toBe(true);
        expect(renderLivePage(v)).toContain('chưa đo được');
    });
});

describe('usageForChild — chỉ hiện lượt tiêu của đúng bé này', () => {
    it('lọc bỏ lượt của bé khác (API trả toàn bộ ví của ba mẹ)', () => {
        expect(usageForChild(USAGE, 'be-1').map(u => u.usage_id)).toEqual(['u1']);
    });

    it('so sánh theo chuỗi để không lệch kiểu id', () => {
        expect(usageForChild([{ user_id: 7, usage_id: 'x' }], '7')).toHaveLength(1);
    });

    it('danh sách rỗng / null không làm nổ', () => {
        expect(usageForChild(null, 'be-1')).toEqual([]);
        expect(usageForChild([], 'be-1')).toEqual([]);
    });
});

describe('formatVnd', () => {
    it('định dạng tiền Việt có dấu phân cách', () => {
        expect(formatVnd(100000)).toBe('100.000đ');
        expect(formatVnd(0)).toBe('0đ');
    });

    it('null coi như 0 chứ không ra "NaNđ"', () => {
        expect(formatVnd(null)).toBe('0đ');
    });
});
