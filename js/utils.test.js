import { describe, it, expect } from 'vitest';
import { escapeHtml, pronBand, masteryBand, wordStrengthBand } from './utils.js';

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
