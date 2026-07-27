import { describe, it, expect } from 'vitest';
import { escapeHtml, pronBand, masteryBand, wordStrengthBand, formatLevel, labelCode } from './utils.js';
import { englishLevelOptions } from './components/config.js';

// Test NỀN (Phase 0): chốt hành vi hiện tại của các hàm thuần KHÔNG đổi trong đợt sửa.
// Mục đích là chứng minh lưới an toàn chạy được, và bắt hồi quy khi các phase sau
// đụng vào utils.js. Ngưỡng điểm lấy theo sonic_backend (backend là chuẩn):
//   - phát âm đạt khi accuracy >= 60 (docs/bao_cao_nghiep_vu_toan_he_thong.md §6)
//   - mastery < 60 là "chưa giỏi" (parent_crud.py:514 lọc weak_skills)
//   - từ ĐÃ THUỘC khi strength >= 80 (curriculum.py:35 MASTERED_STRENGTH)

describe('escapeHtml', () => {
    it('escape đủ 5 ký tự nguy hiểm', () => {
        expect(escapeHtml(`<script>"x"&'y'</script>`)).toBe(
            '&lt;script&gt;&quot;x&quot;&amp;&#039;y&#039;&lt;/script&gt;',
        );
    });

    it('null và undefined thành chuỗi rỗng, không ném lỗi', () => {
        expect(escapeHtml(null)).toBe('');
        expect(escapeHtml(undefined)).toBe('');
    });

    it('số 0 giữ nguyên là "0", không bị nuốt thành rỗng', () => {
        expect(escapeHtml(0)).toBe('0');
    });
});

describe('pronBand — nhãn phát âm cho ba mẹ', () => {
    it('chưa có dữ liệu (null) thì nói rõ "Chưa rõ", không đoán', () => {
        expect(pronBand(null)).toEqual({ label: 'Chưa rõ', cls: 'is-new' });
        expect(pronBand(undefined)).toEqual({ label: 'Chưa rõ', cls: 'is-new' });
    });

    it('accuracy 0 là điểm THẬT (Cần luyện), không phải "chưa đo"', () => {
        expect(pronBand(0).label).toBe('Cần luyện');
    });

    it('mốc 70 và 50 phân 3 mức', () => {
        expect(pronBand(70).label).toBe('Rõ');
        expect(pronBand(69).label).toBe('Tạm');
        expect(pronBand(50).label).toBe('Tạm');
        expect(pronBand(49).label).toBe('Cần luyện');
    });
});

describe('masteryBand — mức nắm kỹ năng', () => {
    it('mốc 60 khớp ngưỡng weak_skills của backend', () => {
        expect(masteryBand(60).label).toBe('Tốt');
        expect(masteryBand(59).label).toBe('Khá');
        expect(masteryBand(30).label).toBe('Khá');
        expect(masteryBand(29).label).toBe('Cần luyện');
    });

    it('không có điểm thì coi là 0 (Cần luyện), không nổ', () => {
        expect(masteryBand(null).label).toBe('Cần luyện');
        expect(masteryBand(undefined).label).toBe('Cần luyện');
    });
});

describe('wordStrengthBand — mức thuộc của từ', () => {
    it('mốc 80 khớp MASTERED_STRENGTH của backend', () => {
        expect(wordStrengthBand(80).label).toBe('Đã thuộc');
        expect(wordStrengthBand(79).label).toBe('Đang nhớ');
        expect(wordStrengthBand(30).label).toBe('Đang nhớ');
        expect(wordStrengthBand(29).label).toBe('Mới học');
    });
});

// ===========================================================================
// RED Phase 4 — §5.5 nhãn cấp độ nói HAI kiểu ở hai màn.
//
// config.js:9-14 khai "nhãn thân thiện ĐỒNG BỘ với Lộ trình/Báo cáo" và dùng
// Vỡ lòng / Cơ bản / Khá cho beginner|elementary|intermediate.
// utils.js:79-90 formatLevel — hàm mà Dashboard, Báo cáo, Không gian học tập
// đều gọi — lại trả Mới bắt đầu / Sơ cấp / Trung cấp.
// Cùng một bé, cùng giá trị 'beginner': màn Cấu hình hiện "Vỡ lòng", màn
// Dashboard hiện "Mới bắt đầu".
//
// Backend map beginner->pre_a1, elementary->a1, intermediate->a2
// (normalize_learning_level) nên hai bộ này phải trùng nhãn.
// ===========================================================================
describe('formatLevel — một cấp độ chỉ được có MỘT tên', () => {
    it('nhãn khớp đúng ô chọn ở màn Cấu hình', () => {
        for (const option of englishLevelOptions) {
            if (option.value === 'auto') continue;
            expect(formatLevel(option.value)).toBe(option.label);
        }
    });

    it('cấp CEFR và cấp cấu hình cùng nghĩa thì cùng nhãn (backend map 1-1)', () => {
        expect(formatLevel('beginner')).toBe(formatLevel('pre_a1'));
        expect(formatLevel('elementary')).toBe(formatLevel('a1'));
        expect(formatLevel('intermediate')).toBe(formatLevel('a2'));
    });

    it('auto vẫn là "Tự động"', () => {
        expect(formatLevel('auto')).toBe('Tự động');
    });
});

// ===========================================================================
// RED Phase 4 — §10 (phát sinh khi soi commit mới của backend).
//
// Commit 7fe5461 doi nhan 29.535 dong `story` -> `listening_short`. Tab Lich su
// (report.js:485-489) in `activity_type` THO, khong qua labelCode, va labelCode
// chi phu 1/10 gia tri backend sinh ra (picture_talk).
// -> ba me se doc dung chu "listening_short" tren man hinh.
// ===========================================================================
describe('labelCode — phủ hết loại hoạt động backend sinh ra', () => {
    // Nguồn: learning_foundation.py (10 giá trị activity_type).
    const BACKEND_ACTIVITY_TYPES = [
        'vocabulary_intro', 'meaning_quiz', 'story', 'listening_short', 'picture_talk',
        'visual_counting', 'sentence_speaking', 'drill', 'challenge', 'placement',
    ];

    it('không để lọt mã kỹ thuật nào ra màn hình', () => {
        for (const code of BACKEND_ACTIVITY_TYPES) {
            expect(labelCode(code)).not.toBe(code);
        }
    });

    it('nhãn tiếng Việt, không dấu gạch dưới', () => {
        for (const code of BACKEND_ACTIVITY_TYPES) {
            expect(labelCode(code)).not.toContain('_');
        }
    });

    it('listening_short — nhãn mới sau commit 7fe5461 của backend', () => {
        expect(labelCode('listening_short')).toBe('bài nghe ngắn');
    });

    it('mã lạ vẫn ra chữ đọc được, không nổ', () => {
        expect(labelCode('mot_ma_la')).toBeTruthy();
        expect(labelCode(null)).toBeTruthy();
    });
});
