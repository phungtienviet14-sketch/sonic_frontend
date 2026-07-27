import { describe, it, expect } from 'vitest';
import { buildHistoryRows } from './report.js';

// ===========================================================================
// RED Phase 4 — §4.5 + §10.
//
// Backend TRA VE san nhung frontend vut di (parent_crud.py:355-357):
//   recent_attempts[].student_answer  <- "con tra loi gi ma sai?" — cau ba me
//   recent_attempts[].expected_answer     hoi nhieu nhat, du lieu co san
//   recent_attempts[].score           <- report.js:481 TINH roi khong render
//
// §10: tab Lich su in activity_type THO. Sau commit 7fe5461 cua backend
// (doi nhan `story` -> `listening_short`) ba me se doc dung chu
// "listening_short" tren man hinh.
// ===========================================================================

const ENGLISH = {
    recent_attempts: [
        {
            attempt_id: 'a1', activity_type: 'meaning_quiz',
            prompt_text: 'Từ "cat" nghĩa là gì?',
            student_answer: 'con chó', expected_answer: 'con mèo',
            correct: false, score: 0, status: 'answered',
            answered_at: '2026-07-27T10:00:00+07:00',
        },
    ],
    recent_activities: [
        {
            activity_type: 'listening_short', topic: 'animals', level: 'a1',
            score: 80, completed_at: '2026-07-27T09:00:00+07:00',
        },
    ],
};

const MATH = {
    recent_attempts: [
        {
            attempt_id: 'a2', activity_type: 'drill',
            prompt_text: '3 + 4 = ?', student_answer: '8', expected_answer: '7',
            correct: false, score: 0, answered_at: '2026-07-27T11:00:00+07:00',
        },
    ],
    recent_activities: [],
};

describe('buildHistoryRows — hiện đủ thứ backend đã trả', () => {
    const rows = buildHistoryRows(ENGLISH, MATH);

    it('gộp cả hai môn', () => {
        expect(rows.map(r => r.subject)).toContain('english');
        expect(rows.map(r => r.subject)).toContain('math');
    });

    it('mới nhất lên trước', () => {
        const dates = rows.map(r => new Date(r.date).getTime());
        expect(dates).toEqual([...dates].sort((a, b) => b - a));
    });

    it('giữ câu trả lời của bé — đây là thứ ba mẹ hỏi nhiều nhất', () => {
        const row = rows.find(r => r.studentAnswer);
        expect(row.studentAnswer).toBeTruthy();
        expect(row.expectedAnswer).toBeTruthy();
    });

    it('bé sai thì kèm đáp án đúng để ba mẹ giảng lại', () => {
        const row = rows.find(r => r.studentAnswer === 'con chó');
        expect(row.expectedAnswer).toBe('con mèo');
        expect(row.correct).toBe(false);
    });

    it('giữ điểm (report.js:481 từng tính rồi vứt)', () => {
        expect(rows.some(r => r.score !== undefined && r.score !== null)).toBe(true);
    });

    it('§10 — loại hoạt động hiện bằng tiếng Việt, KHÔNG lộ "listening_short"', () => {
        const labels = rows.map(r => r.activityLabel).join(' | ');
        expect(labels).not.toContain('listening_short');
        expect(labels).not.toContain('meaning_quiz');
        expect(labels).toContain('bài nghe ngắn');
    });

    it('dữ liệu rỗng / thiếu không làm nổ tab Lịch sử', () => {
        expect(buildHistoryRows({}, {})).toEqual([]);
        expect(buildHistoryRows(null, null)).toEqual([]);
        expect(buildHistoryRows(undefined, undefined)).toEqual([]);
    });

    it('lượt chưa trả lời vẫn vào lịch sử, chỉ là không có câu trả lời', () => {
        const rows2 = buildHistoryRows(
            { recent_attempts: [{ attempt_id: 'x', prompt_text: 'Hỏi gì đó', status: 'pending', created_at: '2026-07-27T08:00:00+07:00' }] },
            {},
        );
        expect(rows2).toHaveLength(1);
        expect(rows2[0].studentAnswer).toBeFalsy();
    });
});
