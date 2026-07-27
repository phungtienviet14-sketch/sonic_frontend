import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    LESSON_LEVEL_OPTIONS,
    lessonStatusView,
    planReorder,
    decideLessonCreate,
    renderLessonCard,
} from './curriculum.js';

// ===========================================================================
// RED Phase 3 — §4.1, §4.2, §2.7.
//
// §4.1 PUT /children/{id}/lessons/{lesson_id} nhan title | word_ids | STATUS |
//      POSITION (parent_api.py:762-766) va serialize_roadmap TRA VE ca status
//      lan position (curriculum.py:94-95). curriculum.js:395-398 chi gui
//      title + word_ids -> ba me khong sap xep lai duoc thu tu bai (du planner
//      lay bai ke theo position ASC, curriculum.py:115) va khong nhin thay be
//      dang o bai nao. Tab Lo trinh TOAN thi co ("Be dang o day",
//      mathRoadmap.js:116) — hai man cung khai niem ma mot man co, mot man khong.
//
// §2.7 curriculum.js:340 hardcode level:'pre_a1' cho MOI bai ba me tao, ke ca
//      khi nap tu bai mau cap a2. Va api.assignLessonTemplate() (duong clone,
//      backend GIU nguyen level+topic goc, parent_api.py:833-836) co trong
//      api.js:287 nhung KHONG NOI NAO GOI.
// ===========================================================================

const STYLESHEET = readFileSync(join(process.cwd(), 'styles.css'), 'utf8');

function classesIn(html) {
    const found = new Set();
    for (const match of html.matchAll(/class="([^"]+)"/g)) {
        for (const name of match[1].trim().split(/\s+/)) {
            if (name && !name.includes('$')) found.add(name);
        }
    }
    return [...found];
}

// Lo trinh mau, dung dang serialize_roadmap tra ve.
const LESSONS = [
    { lesson_id: 'l1', title: 'Con vật', level: 'pre_a1', position: 0, status: 'done', progress: 'done', learned: 5, total: 5, words: [] },
    { lesson_id: 'l2', title: 'Màu sắc', level: 'a1', position: 1, status: 'active', progress: 'learning', learned: 2, total: 6, words: [] },
    { lesson_id: 'l3', title: 'Đồ ăn', level: 'a2', position: 2, status: 'locked', progress: 'new', learned: 0, total: 4, words: [] },
];

// ---------------------------------------------------------------------------
// §4.1 — trang thai bai
// ---------------------------------------------------------------------------
describe('lessonStatusView — ba mẹ phải thấy bé đang ở bài nào', () => {
    it('active = bé đang học bài này', () => {
        expect(lessonStatusView('active').label).toBe('Đang học');
    });

    it('done = đã xong', () => {
        expect(lessonStatusView('done').label).toBe('Đã xong');
    });

    it('locked = chưa mở', () => {
        expect(lessonStatusView('locked').label).toBe('Chưa mở');
    });

    it('status lạ / thiếu không làm vỡ màn', () => {
        expect(lessonStatusView(null).label).toBeTruthy();
        expect(lessonStatusView('trang_thai_la').label).toBeTruthy();
    });
});

describe('renderLessonCard — hiện trạng thái và dùng đúng class của app', () => {
    it('bài đang học được đánh dấu rõ ràng', () => {
        expect(renderLessonCard(LESSONS[1], { isEditing: false, index: 1, total: 3 }))
            .toContain('Đang học');
    });

    it('mọi class đều tồn tại thật trong styles.css', () => {
        const html = LESSONS.map((l, i) => renderLessonCard(l, { isEditing: false, index: i, total: 3 })).join('');
        expect(classesIn(html).filter(name => !STYLESHEET.includes(`.${name}`))).toEqual([]);
    });

    it('có nút đổi thứ tự lên/xuống', () => {
        const html = renderLessonCard(LESSONS[1], { isEditing: false, index: 1, total: 3 });
        expect(html).toContain('move-up');
        expect(html).toContain('move-down');
    });
});

// ---------------------------------------------------------------------------
// §4.1 — doi thu tu bai.
// Backend dat position THANG, KHONG tu don lai cac bai khac (curriculum.py:485-495)
// -> frontend phai tu hoan doi bang 2 lenh.
// ---------------------------------------------------------------------------
describe('planReorder — dựng 2 lệnh hoán đổi position', () => {
    it('đẩy bài giữa lên trên thì hoán đổi position với bài liền trước', () => {
        expect(planReorder(LESSONS, 'l2', 'up')).toEqual([
            { lesson_id: 'l2', position: 0 },
            { lesson_id: 'l1', position: 1 },
        ]);
    });

    it('đẩy bài giữa xuống dưới thì hoán đổi với bài liền sau', () => {
        expect(planReorder(LESSONS, 'l2', 'down')).toEqual([
            { lesson_id: 'l2', position: 2 },
            { lesson_id: 'l3', position: 1 },
        ]);
    });

    it('bài đầu không đẩy lên được -> null, đừng gửi lệnh vô nghĩa', () => {
        expect(planReorder(LESSONS, 'l1', 'up')).toBeNull();
    });

    it('bài cuối không đẩy xuống được -> null', () => {
        expect(planReorder(LESSONS, 'l3', 'down')).toBeNull();
    });

    it('không tìm thấy bài -> null, không nổ', () => {
        expect(planReorder(LESSONS, 'khong-co', 'up')).toBeNull();
    });

    it('hoán đổi theo GIÁ TRỊ position thật, không theo chỉ số mảng', () => {
        const thua = [
            { lesson_id: 'a', position: 10 },
            { lesson_id: 'b', position: 25 },
        ];
        expect(planReorder(thua, 'b', 'up')).toEqual([
            { lesson_id: 'b', position: 10 },
            { lesson_id: 'a', position: 25 },
        ]);
    });
});

// ---------------------------------------------------------------------------
// §2.7 — tao bai: clone bai mau vs bai tu tao
// ---------------------------------------------------------------------------
describe('LESSON_LEVEL_OPTIONS — đúng 3 cấp backend nhận', () => {
    it('chỉ pre_a1 | a1 | a2 (parent_api.py:841)', () => {
        expect(LESSON_LEVEL_OPTIONS.map(o => o.value)).toEqual(['pre_a1', 'a1', 'a2']);
    });
});

describe('decideLessonCreate — chọn đường clone hay đường tự tạo', () => {
    const TEMPLATE = { lesson_id: 'tpl-1', title: 'Con vật', level: 'a2' };

    it('chọn bài mẫu và KHÔNG sửa gì -> clone, giữ nguyên level + topic gốc', () => {
        expect(decideLessonCreate({
            template: TEMPLATE,
            templateWordIds: ['w1', 'w2'],
            title: 'Con vật',
            wordIds: ['w1', 'w2'],
            level: 'pre_a1',
        })).toEqual({ mode: 'template', templateId: 'tpl-1' });
    });

    it('thêm từ vào bài mẫu -> thành bài tự tạo, KHÔNG bị ép về pre_a1', () => {
        const result = decideLessonCreate({
            template: TEMPLATE,
            templateWordIds: ['w1', 'w2'],
            title: 'Con vật của con',
            wordIds: ['w1', 'w2', 'w3'],
            level: 'a2',
        });
        expect(result.mode).toBe('custom');
        expect(result.level).toBe('a2');
    });

    it('không chọn bài mẫu -> bài tự tạo với cấp ba mẹ chọn', () => {
        const result = decideLessonCreate({ template: null, title: 'Nhà mình', wordIds: ['w9'], level: 'a1' });
        expect(result).toMatchObject({ mode: 'custom', title: 'Nhà mình', level: 'a1', word_ids: ['w9'] });
    });

    it('cấp lạ thì về pre_a1 để backend không trả 400', () => {
        expect(decideLessonCreate({ template: null, title: 'X', wordIds: [], level: 'b2' }).level).toBe('pre_a1');
        expect(decideLessonCreate({ template: null, title: 'X', wordIds: [] }).level).toBe('pre_a1');
    });

    it('đổi thứ tự từ trong bài mẫu cũng tính là tự tạo (thứ tự có nghĩa)', () => {
        const result = decideLessonCreate({
            template: TEMPLATE, templateWordIds: ['w1', 'w2'],
            title: 'Con vật', wordIds: ['w2', 'w1'], level: 'a2',
        });
        expect(result.mode).toBe('custom');
    });
});
