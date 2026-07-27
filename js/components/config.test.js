import { describe, it, expect } from 'vitest';
import { PERSONALITY_OPTIONS, buildTeachingConfigPayload } from './config.js';

// ===========================================================================
// RED Phase 1 — §2.1 (bug nặng nhất báo cáo tìm được).
//
// docker/init.sql:46   personality VARCHAR(50) DEFAULT 'friendly'
// parent_crud.py:155   tao be moi = INSERT INTO teaching_config (user_id) tran
//                      -> MOI be moi co personality = 'friendly'
// config.js:77-81      <select> CHI co playful | patient | strict
//
// 'friendly' khong khop option nao -> trinh duyet chon option DAU (playful).
// Ba me sua mot thu khac roi bam Luu -> tinh cach robot bi ghi de thanh
// 'playful' ma ho khong he cham vao o do. prompt_builder.py:60-66 phan biet
// that (friendly = "thong minh, vui ve, than thien"; playful = "nhi nhanh,
// bien bai hoc thanh tro choi") -> giong day cua robot doi that.
// ===========================================================================

describe('PERSONALITY_OPTIONS — phải phủ hết giá trị backend lưu được', () => {
    // Nguồn: prompt_builder.py:60-66 (map persona) + docker/init.sql:46 (default).
    const BACKEND_PERSONALITIES = ['friendly', 'playful', 'patient', 'strict'];

    it('có đủ 4 giá trị backend hiểu được', () => {
        const values = PERSONALITY_OPTIONS.map(o => o.value);
        for (const p of BACKEND_PERSONALITIES) {
            expect(values).toContain(p);
        }
    });

    it('phủ được DEFAULT của DB là "friendly" — nếu thiếu, mọi bé mới bị đổi âm thầm', () => {
        expect(PERSONALITY_OPTIONS.map(o => o.value)).toContain('friendly');
    });

    it('không thừa giá trị backend không hiểu', () => {
        for (const option of PERSONALITY_OPTIONS) {
            expect(BACKEND_PERSONALITIES).toContain(option.value);
        }
    });

    it('mỗi option đều có nhãn tiếng Việt cho ba mẹ', () => {
        for (const option of PERSONALITY_OPTIONS) {
            expect(typeof option.label).toBe('string');
            expect(option.label.length).toBeGreaterThan(0);
        }
    });
});

// ===========================================================================
// RED Phase 1 — §2.6 lost update.
//
// config.js:304-309 co y gui lai 4 truong Toan doc luc MO trang, kem chu thich
// "de KHONG ghi de null". Ly do do SAI: parent_api.py:524 da
// `config_in.dict(exclude_unset=True)` + loc `if v is not None` -> truong khong
// gui thi khong bi dung. Gui lai = lost update: he thong doi math_level giua
// luc mo trang va luc bam Luu thi gia tri cu bi ghi de nguoc.
// ===========================================================================

const FORM = {
    personality: 'friendly',
    dailyLimitMinutes: 30,
    scheduleDays: ['Mon', 'Wed'],
    scheduleTime: '19:00',
    englishEnabled: true,
    englishLevel: 'auto',
    englishInstruction: '',
    mathEnabled: true,
    mathInstruction: '',
    encouragementLevel: 'high',
    languageRatio: 'vi_primary',
    topicsBlocked: [],
    cameraLearningEnabled: true,
    lessonRedirectEnabled: true,
};

describe('buildTeachingConfigPayload — chỉ gửi thứ ba mẹ thật sự chỉnh', () => {
    it('KHÔNG gửi 4 trường Toán do hệ thống kiểm soát (chống lost update)', () => {
        const payload = buildTeachingConfigPayload(FORM);
        expect(payload).not.toHaveProperty('math_level');
        expect(payload).not.toHaveProperty('math_operations');
        expect(payload).not.toHaveProperty('math_difficulty');
        expect(payload).not.toHaveProperty('math_word_problems');
    });

    it('vẫn gửi bật/tắt môn Toán và hướng dẫn riêng Toán (ba mẹ chỉnh được)', () => {
        const payload = buildTeachingConfigPayload({ ...FORM, mathEnabled: false, mathInstruction: 'cham thoi' });
        expect(payload.math_enabled).toBe(false);
        expect(payload.math_custom_instructions).toBe('cham thoi');
    });

    it('english_enabled = false phải gửi được (false KHÁC null — backend lọc None chứ không lọc False)', () => {
        const payload = buildTeachingConfigPayload({ ...FORM, englishEnabled: false });
        expect(payload.english_enabled).toBe(false);
    });

    it('topics_blocked rỗng vẫn gửi — để ba mẹ xoá hết thẻ chặn được', () => {
        const payload = buildTeachingConfigPayload({ ...FORM, topicsBlocked: [] });
        expect(payload.topics_blocked).toEqual([]);
    });

    it('study_schedule đúng dạng {days, time} backend chờ (init.sql:50)', () => {
        const payload = buildTeachingConfigPayload(FORM);
        expect(payload.study_schedule).toEqual({ days: ['Mon', 'Wed'], time: '19:00' });
    });

    it('kẹp số phút vào 5..600 để không bắn 422 vô ích (parent_api.py:369)', () => {
        expect(buildTeachingConfigPayload({ ...FORM, dailyLimitMinutes: 5000 }).daily_limit_minutes).toBe(600);
        expect(buildTeachingConfigPayload({ ...FORM, dailyLimitMinutes: 1 }).daily_limit_minutes).toBe(5);
        expect(buildTeachingConfigPayload({ ...FORM, dailyLimitMinutes: NaN }).daily_limit_minutes).toBe(30);
    });
});
