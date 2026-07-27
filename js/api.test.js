import { describe, it, expect } from 'vitest';
import { readApiError, BACKEND_LIMITS } from './api.js';

// ===========================================================================
// RED Phase 1 — §2.2 báo cáo rà soát.
//
// Backend KHÔNG đăng ký exception_handler nào (đã kiểm: grep -rn
// "exception_handler" sonic_backend/app/ -> rỗng), nên lỗi 422 trả về đúng
// dạng mặc định của FastAPI: {"detail": [ {loc, msg, type}, ... ]} — detail là
// MẢNG. api.js:66 làm `new Error(data.detail || ...)` -> message thành
// "[object Object]".
//
// Cấm sửa backend trong đợt này -> frontend phải TỰ bóc mảng đó.
// ===========================================================================

describe('readApiError — bóc lỗi FastAPI thành câu tiếng Việt', () => {
    it('422 của FastAPI (detail là MẢNG) KHÔNG được ra "[object Object]"', () => {
        const payload = {
            detail: [
                {
                    type: 'string_too_short',
                    loc: ['body', 'password'],
                    msg: 'String should have at least 8 characters',
                },
            ],
        };
        const message = readApiError(payload);
        expect(message).not.toContain('[object Object]');
        expect(message).toContain('Mật khẩu');
    });

    it('dịch được tên trường sang nhãn ba mẹ đọc hiểu', () => {
        const message = readApiError({
            detail: [{ loc: ['body', 'daily_limit_minutes'], msg: 'Input should be less than or equal to 600' }],
        });
        expect(message).toContain('Số phút mỗi ngày');
    });

    it('nhiều lỗi cùng lúc thì gộp, không nuốt mất lỗi nào', () => {
        const message = readApiError({
            detail: [
                { loc: ['body', 'password'], msg: 'too short' },
                { loc: ['body', 'full_name'], msg: 'required' },
            ],
        });
        expect(message).toContain('Mật khẩu');
        expect(message).toContain('Họ tên');
    });

    it('detail là CHUỖI (400/401/403 do backend tự raise) thì giữ nguyên', () => {
        expect(readApiError({ detail: 'Email hoac mat khau khong dung' }))
            .toBe('Email hoac mat khau khong dung');
    });

    it('trường loc không nhận diện được vẫn phải ra câu đọc được', () => {
        const message = readApiError({ detail: [{ loc: ['body', 'truong_la'], msg: 'boom' }] });
        expect(message).not.toContain('[object Object]');
        expect(message.length).toBeGreaterThan(0);
    });

    it('payload rỗng / null thì dùng câu dự phòng, không ném lỗi', () => {
        expect(readApiError(null, 'Không gọi được máy chủ')).toBe('Không gọi được máy chủ');
        expect(readApiError({}, 'Không gọi được máy chủ')).toBe('Không gọi được máy chủ');
    });

    it('dạng {error: "..."} vẫn đọc được (đường cũ api.js:66)', () => {
        expect(readApiError({ error: 'loi cu' })).toBe('loi cu');
    });
});

// ===========================================================================
// RED Phase 1 — §2.2 phần ràng buộc nhập liệu.
// Frontend đang cho nhập RỘNG HƠN backend -> người dùng chạm 422 một cách vô ích:
//   config.js:93     <input max="1000">  vs  parent_api.py:369  le=600
//   dashboard.js:223 <input max="15">    vs  parent_api.py:339  le=18
//   auth.js:322      không có minlength  vs  parent_api.py:309  min_length=8
// Gom về MỘT nguồn để không lệch nữa. Backend là chuẩn.
// ===========================================================================

describe('BACKEND_LIMITS — soi gương ràng buộc của sonic_backend', () => {
    it('mật khẩu ĐĂNG KÝ tối thiểu 8 (parent_api.py:309)', () => {
        expect(BACKEND_LIMITS.registerPassword.min).toBe(8);
    });

    it('mật khẩu ĐỔI tối thiểu 6 — backend cố ý khác đăng ký (parent_api.py:350)', () => {
        expect(BACKEND_LIMITS.changePassword.min).toBe(6);
    });

    it('số phút mỗi ngày 5..600 (parent_api.py:369)', () => {
        expect(BACKEND_LIMITS.dailyLimitMinutes).toEqual({ min: 5, max: 600 });
    });

    it('tuổi bé 1..18 — dùng CHUNG cho cả form thêm và form sửa (parent_api.py:339)', () => {
        expect(BACKEND_LIMITS.childAge).toEqual({ min: 1, max: 18 });
    });

    it('hướng dẫn riêng tối đa 1500 ký tự (parent_api.py:360,367)', () => {
        expect(BACKEND_LIMITS.customInstructions.max).toBe(1500);
    });

    it('họ tên tối đa 100 ký tự (parent_api.py:338)', () => {
        expect(BACKEND_LIMITS.fullName.max).toBe(100);
    });
});
