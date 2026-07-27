import { describe, it, expect } from 'vitest';
import { childCardState, OVERVIEW_ERROR } from './dashboard.js';

// ===========================================================================
// RED Phase 1 — §2.4 "im lặng nói dối".
//
// dashboard.js:43-50 khi getOverview loi:  state.overviewCache[id] = null
// dashboard.js:384   phan biet dang-tai bang:  !(child.user_id in cache)
//
// Sau catch, KEY da ton tai -> coi nhu tai xong -> ve the voi overview=null:
// "0/30 phut", "0 luot Anh", "0 luot Toan", va chip alerts.length ? warning
// : ok  ->  hien "On dinh".
//
// Backend chi tra 404 khi route khong ton tai; loi DB tra 500 -> roi thang vao
// nhanh nay (overviewFallback.js:7 chi fallback khi status === 404). Ba me
// nhin thay "be on, chua hoc phut nao" trong khi backend dang hong.
//
// Can BA trang thai tuong minh, khong the suy tu "key co trong object" nua.
// ===========================================================================

describe('childCardState — phân biệt đang tải / có dữ liệu / lỗi', () => {
    it('chưa có key trong cache = ĐANG TẢI', () => {
        expect(childCardState({}, 'be-1')).toBe('loading');
    });

    it('có dữ liệu overview = SẴN SÀNG', () => {
        const cache = { 'be-1': { subjects: {}, daily_usage: {} } };
        expect(childCardState(cache, 'be-1')).toBe('ready');
    });

    it('tải lỗi = LỖI, TUYỆT ĐỐI không được thành "ready" rồi hiện số 0', () => {
        const cache = { 'be-1': OVERVIEW_ERROR };
        expect(childCardState(cache, 'be-1')).toBe('error');
    });

    it('null lọt vào cache (mã cũ ghi null khi catch) cũng phải là LỖI, không phải ready', () => {
        expect(childCardState({ 'be-1': null }, 'be-1')).toBe('error');
    });

    it('undefined tường minh cũng là ĐANG TẢI, không phải lỗi', () => {
        expect(childCardState({ 'be-1': undefined }, 'be-1')).toBe('loading');
    });

    it('cache null/undefined không làm nổ hàm', () => {
        expect(childCardState(null, 'be-1')).toBe('loading');
        expect(childCardState(undefined, 'be-1')).toBe('loading');
    });

    it('OVERVIEW_ERROR là sentinel riêng, không nhầm với overview thật', () => {
        expect(OVERVIEW_ERROR).toBeTruthy();
        expect(childCardState({ x: { subjects: {} } }, 'x')).toBe('ready');
    });
});
