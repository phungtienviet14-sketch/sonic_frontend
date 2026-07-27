import { api } from '../api.js';
import { navigateTo, paths } from '../navigation.js';
import { state } from '../state.js';
import { appElement } from './auth.js';
import { escapeHtml, refreshIcons, showToast, pronBand } from '../utils.js';

// GĐ-Lesson — màn "Lộ trình bài học" cho phụ huynh: xem/sửa tập từ mỗi bài + 2 báo cáo.
// docs/bai_hoc_tieng_anh_co_kiem_soat.md. Theo pattern full re-render của app.

// Nhãn thân thiện cho phụ huynh (giấu số kỹ thuật).
const LESSON_PROGRESS = {
    new: { label: 'Chưa học', cls: 'is-new' },
    learning: { label: 'Đang học', cls: 'is-learning' },
    done: { label: 'Hoàn thành', cls: 'is-done' },
    empty: { label: 'Chưa có từ', cls: 'is-empty' },
};
const WORD_STATE = {
    new: 'st-new',
    learning: 'st-learning',
    mastered: 'st-mastered',
};

function levelLabel(level) {
    return { pre_a1: 'Vỡ lòng', a1: 'Cơ bản', a2: 'Khá' }[level] || (level || '');
}

// Đúng 3 cấp backend nhận cho bài của bé (parent_api.py:841). Nhãn đồng bộ levelLabel.
export const LESSON_LEVEL_OPTIONS = [
    { value: 'pre_a1', label: 'Vỡ lòng' },
    { value: 'a1', label: 'Cơ bản' },
    { value: 'a2', label: 'Khá' },
];

// Trạng thái bài TRONG LỘ TRÌNH (child_lesson_roadmap.status) — khác `progress`
// (suy từ số từ đã thuộc). Backend vẫn trả trường này (curriculum.py:95) nhưng màn
// này chưa từng hiện, nên ba mẹ không biết bé đang học bài nào — trong khi tab
// Lộ trình Toán thì có ("Bé đang ở đây", mathRoadmap.js:116).
const LESSON_STATUS_VIEW = {
    active: { label: 'Đang học', chip: 'warning', icon: 'play' },
    done: { label: 'Đã xong', chip: 'ok', icon: 'circle-check' },
    locked: { label: 'Chưa mở', chip: 'muted-chip', icon: 'lock' },
};

export function lessonStatusView(status) {
    return LESSON_STATUS_VIEW[status] || { label: 'Chưa rõ', chip: 'muted-chip', icon: 'circle-help' };
}

/**
 * Dựng 2 lệnh hoán đổi `position` để đẩy một bài lên/xuống (hàm THUẦN).
 *
 * Backend đặt `position` THẲNG và KHÔNG tự dồn lại các bài khác
 * (curriculum.py:485-495) nên frontend phải tự hoán đổi bằng hai lệnh PUT.
 * Hoán đổi theo GIÁ TRỊ position thật, không theo chỉ số mảng: lộ trình có thể
 * mang position thưa (10, 25...) và gán theo chỉ số sẽ xáo tung thứ tự.
 *
 * Trả null khi không đẩy được (bài đầu/cuối, hoặc không tìm thấy) — để chỗ gọi
 * khỏi bắn lệnh vô nghĩa lên server.
 */
export function planReorder(lessons, lessonId, direction) {
    const ordered = [...(lessons || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const index = ordered.findIndex(lesson => lesson.lesson_id === lessonId);
    if (index < 0) return null;

    const neighborIndex = direction === 'up' ? index - 1 : index + 1;
    if (neighborIndex < 0 || neighborIndex >= ordered.length) return null;

    const current = ordered[index];
    const neighbor = ordered[neighborIndex];
    return [
        { lesson_id: current.lesson_id, position: neighbor.position ?? 0 },
        { lesson_id: neighbor.lesson_id, position: current.position ?? 0 },
    ];
}

/**
 * Quyết định thêm bài bằng đường CLONE bài mẫu hay đường TỰ TẠO (hàm THUẦN).
 *
 * Ba mẹ chọn bài mẫu rồi không sửa gì -> dùng `assignLessonTemplate`: backend giữ
 * nguyên `level` + `topic` gốc của bài mẫu (parent_api.py:833-836). Đường này có
 * sẵn trong api.js nhưng trước đây không nơi nào gọi, nên mọi bài đều đi đường tự
 * tạo và bị hardcode `level: 'pre_a1'` — bài mẫu cấp a2 cũng hiện thành "Vỡ lòng".
 */
export function decideLessonCreate({ template, templateWordIds, title, wordIds, level, topic }) {
    const words = wordIds || [];
    const templateWords = templateWordIds || [];
    const sameWords = Boolean(template)
        && words.length === templateWords.length
        // So theo THỨ TỰ: tập từ của bài có thứ tự dạy, đảo chỗ là bài khác.
        && words.every((id, i) => id === templateWords[i]);
    const sameTitle = Boolean(template) && (title || '').trim() === (template.title || '').trim();

    if (template && sameWords && sameTitle) {
        return { mode: 'template', templateId: template.lesson_id };
    }

    const allowed = LESSON_LEVEL_OPTIONS.map(option => option.value);
    return {
        mode: 'custom',
        title: (title || '').trim(),
        level: allowed.includes(level) ? level : 'pre_a1',
        topic: topic || template?.topic || null,
        word_ids: words,
    };
}

let _data = { lessons: [], templates: [], pron: { words: [] }, vocab: { words: [] } };
let editorLessonId = null;   // bài đang mở trình sửa từ
let editWords = [];          // [{word_id, word, meaning_vi}] — tập từ đang sửa
let editTitle = '';          // tên bài đang sửa
let searchResults = [];
let searchQuery = '';

// Builder "Tạo / thêm chủ đề": nạp từ bài mẫu (+ tên) rồi tìm thêm từ và tạo.
let builderTitle = '';
let builderWords = [];       // [{word_id, word, meaning_vi}]
let builderResults = [];
let builderQuery = '';
let builderLevel = 'pre_a1'; // cấp của bài TỰ TẠO (ba mẹ chọn, không ép cứng nữa)
let builderTemplate = null;  // bài mẫu đang nạp — để biết còn "nguyên bản" không
let builderTemplateWordIds = [];
// §4.2 — backend cho lọc mà UI trước đây không dùng: /lessons/templates?level=
// và /vocabulary?topic=&level=. Ngân hàng từ có 1.969 từ / 22 chủ đề / 3 cấp,
// chỉ một ô tìm-theo-chữ là quá thô.
let templateLevelFilter = '';
let searchTopicFilter = '';
let searchLevelFilter = '';

// Chủ đề lấy từ chính danh sách bài mẫu backend trả về — dùng giá trị THẬT thay vì
// đoán 22 chủ đề rồi gõ sai một cái là lọc ra rỗng.
function topicOptions() {
    const topics = [...new Set(_data.templates.map(t => t.topic).filter(Boolean))].sort();
    return topics
        .map(topic => `<option value="${escapeHtml(topic)}" ${searchTopicFilter === topic ? 'selected' : ''}>${escapeHtml(topic)}</option>`)
        .join('');
}

function captureEditorInputs() {
    // Giữ giá trị đang gõ qua các lần re-render (editor + builder).
    const editTitleEl = document.getElementById('editLessonTitle');
    if (editTitleEl) editTitle = editTitleEl.value;
    const editSearchEl = document.getElementById('vocabSearch');
    if (editSearchEl) searchQuery = editSearchEl.value;
    const builderTitleEl = document.getElementById('builderTitle');
    if (builderTitleEl) builderTitle = builderTitleEl.value;
    const builderSearchEl = document.getElementById('builderSearch');
    if (builderSearchEl) builderQuery = builderSearchEl.value;
    const builderLevelEl = document.getElementById('builderLevel');
    if (builderLevelEl) builderLevel = builderLevelEl.value;
    const topicEl = document.getElementById('searchTopic');
    if (topicEl) searchTopicFilter = topicEl.value;
    const levelEl = document.getElementById('searchLevel');
    if (levelEl) searchLevelFilter = levelEl.value;
}

function resetBuilder() {
    builderTitle = '';
    builderWords = [];
    builderResults = [];
    builderQuery = '';
    builderLevel = 'pre_a1';
    builderTemplate = null;
    builderTemplateWordIds = [];
}

export async function renderCurriculum() {
    if (!state.currentChild) {
        navigateTo(paths.dashboard(), { replace: true });
        return;
    }
    appElement.innerHTML = `<div class="loader"></div><p class="text-center">Đang tải lộ trình bài học...</p>`;
    try {
        await loadData();
        editorLessonId = null;
        editWords = [];
        searchResults = [];
        searchQuery = '';
        resetBuilder();
        paint();
    } catch (error) {
        appElement.innerHTML = `
            <main class="page-shell narrow" id="curriculumRoot">
                <div class="surface error-panel">
                    <h2>Không tải được lộ trình</h2>
                    <p>${escapeHtml(error.message || 'Đã có lỗi xảy ra.')}</p>
                    <button class="btn btn-primary" data-action="back" type="button">
                        <i data-lucide="arrow-left"></i><span>Trở lại</span>
                    </button>
                </div>
            </main>`;
        bindRoot();
        refreshIcons();
    }
}

async function loadData() {
    const childId = state.currentChild.user_id;
    const [lessons, templates, pron, vocab] = await Promise.all([
        api.getChildLessons(childId),
        api.getLessonTemplates(),
        api.getPronunciationReport(childId),
        api.getVocabularyReport(childId),
    ]);
    _data = { lessons, templates, pron, vocab };
}

function paint() {
    const childName = escapeHtml(state.currentChild.full_name || 'bé');
    appElement.innerHTML = `
        <main class="page-shell" id="curriculumRoot">
            <header class="workspace-header surface">
                <button class="btn btn-outline btn-inline" data-action="back" type="button">
                    <i data-lucide="arrow-left"></i><span>Trở lại</span>
                </button>
                <div class="workspace-title">
                    <div>
                        <p class="eyebrow">Lộ trình Tiếng Anh</p>
                        <h1>Bài học của ${childName}</h1>
                    </div>
                </div>
            </header>

            ${renderAddLessonPanel()}
            ${renderLessonsPanel()}
            ${renderPronunciationReport()}
            ${renderVocabularyReport()}
        </main>`;
    bindRoot();
    refreshIcons();
}

function renderAddLessonPanel() {
    // Lọc bài mẫu theo cấp trước khi đổ vào ô chọn — trước đây toàn bộ bài mẫu dồn
    // vào một <select> phẳng, không nhóm, không lọc.
    const visibleTemplates = templateLevelFilter
        ? _data.templates.filter(t => t.level === templateLevelFilter)
        : _data.templates;
    const options = ['<option value="">— Chọn bài mẫu để nạp từ (tùy chọn) —</option>']
        .concat(visibleTemplates.map(t =>
            `<option value="${escapeHtml(t.lesson_id)}">${escapeHtml(t.title)} (${escapeHtml(levelLabel(t.level))})</option>`))
        .join('');
    const chips = builderWords
        .map(w => `<span class="word-chip">${escapeHtml(w.word)} <small>(${escapeHtml(w.meaning_vi || '')})</small> <button data-action="builder-remove-word" data-word="${escapeHtml(w.word_id)}" type="button" aria-label="Bỏ từ">×</button></span>`)
        .join('');
    const results = builderResults
        .map(w => `<button class="btn btn-outline btn-inline" data-action="builder-add-word" data-word="${escapeHtml(w.word_id)}" type="button">+ ${escapeHtml(w.word)} <small>(${escapeHtml(w.meaning_vi || '')})</small></button>`)
        .join('');
    return `
        <section class="surface lesson-builder" style="margin-bottom:1rem;">
            <div class="section-head"><h2>Tạo / thêm chủ đề vào lộ trình</h2></div>
            <label class="lesson-field">
                <span>Tên chủ đề</span>
                <input id="builderTitle" class="lesson-input" value="${escapeHtml(builderTitle)}"
                       placeholder="vd: Động vật của con (để trống sẽ lấy tên bài mẫu)" />
            </label>
            <label class="lesson-field">
                <span>Lọc bài mẫu theo cấp</span>
                <select id="templateLevelFilter" class="lesson-input" aria-label="Lọc bài mẫu theo cấp">
                    <option value="">Tất cả các cấp</option>
                    ${LESSON_LEVEL_OPTIONS.map(o => `<option value="${o.value}" ${templateLevelFilter === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
            </label>
            <label class="lesson-field">
                <span>Nạp từ bài mẫu (tùy chọn)</span>
                <select id="templateSelect" class="lesson-input" aria-label="Chọn bài mẫu">${options}</select>
            </label>
            <label class="lesson-field">
                <span>Cấp của chủ đề</span>
                <select id="builderLevel" class="lesson-input" aria-label="Cấp của chủ đề">
                    ${LESSON_LEVEL_OPTIONS.map(o => `<option value="${o.value}" ${builderLevel === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
                <small class="muted">Giữ nguyên bài mẫu thì Sonic tự dùng cấp gốc của bài.</small>
            </label>
            <p class="eyebrow">Tập từ của chủ đề (${builderWords.length})</p>
            <div class="word-chips">${chips || '<span class="muted">Chưa có từ. Chọn bài mẫu hoặc tìm thêm từ bên dưới.</span>'}</div>
            <div class="lesson-search">
                <input id="builderSearch" class="lesson-input" value="${escapeHtml(builderQuery)}"
                       placeholder="Tìm từ để thêm (vd: cat, màu, con chó)" />
                <select id="searchTopic" class="lesson-input" aria-label="Lọc theo chủ đề">
                    <option value="">Mọi chủ đề</option>
                    ${topicOptions()}
                </select>
                <select id="searchLevel" class="lesson-input" aria-label="Lọc theo cấp">
                    <option value="">Mọi cấp</option>
                    ${LESSON_LEVEL_OPTIONS.map(o => `<option value="${o.value}" ${searchLevelFilter === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
                </select>
                <button class="btn btn-outline btn-inline" data-action="builder-search" type="button"><i data-lucide="search"></i><span>Tìm</span></button>
            </div>
            ${results ? `<div class="word-chips">${results}</div>` : ''}
            <div style="margin-top:.85rem;display:flex;gap:.5rem;flex-wrap:wrap;">
                <button class="btn btn-primary btn-inline" data-action="create-lesson" type="button"><i data-lucide="plus"></i><span>Thêm vào lộ trình</span></button>
                <button class="btn btn-outline btn-inline" data-action="builder-reset" type="button"><span>Xóa hết</span></button>
            </div>
        </section>`;
}

function renderLessonsPanel() {
    if (!_data.lessons.length) {
        return `<section class="surface"><p class="muted">Bé chưa có bài học nào. Hãy tạo/thêm chủ đề ở khung trên (chọn bài mẫu hoặc tự thêm từ).</p></section>`;
    }
    return `
        <section class="surface" style="margin-bottom:1rem;">
            <div class="section-head"><h2>Lộ trình (${_data.lessons.length} bài)</h2></div>
            <div class="lesson-list">
                ${_data.lessons.map((lesson, index) => renderLessonCard(lesson, {
                    isEditing: editorLessonId === lesson.lesson_id,
                    index,
                    total: _data.lessons.length,
                })).join('')}
            </div>
        </section>`;
}

export function renderLessonCard(lesson, { isEditing = false, index = 0, total: lessonCount = 1 } = {}) {
    const prog = LESSON_PROGRESS[lesson.progress] || LESSON_PROGRESS.new;
    const statusView = lessonStatusView(lesson.status);
    const chips = (lesson.words || [])
        .map(w => {
            const cls = WORD_STATE[w.state] || WORD_STATE.new;
            const flag = w.forgets_meaning ? ' <span class="chip-flag" title="Bé hay quên nghĩa từ này">hay quên</span>' : '';
            return `<span class="word-chip ${cls}">${escapeHtml(w.word)} <small>(${escapeHtml(w.meaning_vi || '')})</small>${flag}</span>`;
        })
        .join('');
    const total = lesson.total || 0;
    const learned = lesson.learned || 0;
    const pct = total ? Math.round((learned * 100) / total) : 0;
    return `
        <article class="surface" data-lesson="${escapeHtml(lesson.lesson_id)}">
            <div class="section-head compact-head">
                <div>
                    <strong>${escapeHtml(lesson.title || 'Bài học')}</strong>
                    <p class="muted">Bài ${index + 1} · ${escapeHtml(levelLabel(lesson.level))} · <span class="lesson-badge ${prog.cls}">${prog.label}</span></p>
                </div>
                <span class="status-chip ${statusView.chip}">
                    <i data-lucide="${statusView.icon}"></i><span>${statusView.label}</span>
                </span>
                <div style="display:flex;gap:.4rem;flex-wrap:wrap;">
                    <button class="btn btn-outline btn-inline" data-action="move-up" data-lesson="${escapeHtml(lesson.lesson_id)}"
                            type="button" aria-label="Đẩy bài lên trước" ${index === 0 ? 'disabled' : ''}><i data-lucide="arrow-up"></i></button>
                    <button class="btn btn-outline btn-inline" data-action="move-down" data-lesson="${escapeHtml(lesson.lesson_id)}"
                            type="button" aria-label="Đẩy bài xuống sau" ${index >= lessonCount - 1 ? 'disabled' : ''}><i data-lucide="arrow-down"></i></button>
                    <button class="btn btn-outline btn-inline" data-action="edit-lesson" data-lesson="${escapeHtml(lesson.lesson_id)}" type="button"><i data-lucide="pencil"></i><span>Sửa từ</span></button>
                    <button class="btn btn-outline btn-inline" data-action="remove-lesson" data-lesson="${escapeHtml(lesson.lesson_id)}" type="button"><i data-lucide="trash-2"></i><span>Xóa</span></button>
                </div>
            </div>
            ${total ? `<div class="lesson-progress"><div class="lesson-progress-bar"><span style="width:${pct}%"></span></div><small>Đã thuộc ${learned}/${total} từ</small></div>` : ''}
            <div class="word-chips">${chips || '<span class="muted">Bài chưa có từ nào.</span>'}</div>
            ${isEditing ? renderEditor(lesson) : ''}
        </article>`;
}

function renderEditor(lesson) {
    const working = editWords
        .map(w => `<span class="word-chip">${escapeHtml(w.word)} <button data-action="remove-word" data-word="${escapeHtml(w.word_id)}" type="button" aria-label="Bỏ từ">×</button></span>`)
        .join('');
    const results = searchResults
        .map(w => `<button class="btn btn-outline btn-inline" data-action="add-word" data-word="${escapeHtml(w.word_id)}" type="button">+ ${escapeHtml(w.word)} <small>(${escapeHtml(w.meaning_vi || '')})</small></button>`)
        .join('');
    return `
        <div class="lesson-editor" style="margin-top:.75rem;border-top:1px solid var(--border,#eee);padding-top:.75rem;">
            <p class="eyebrow">Tên bài</p>
            <input id="editLessonTitle" class="lesson-input" value="${escapeHtml(editTitle)}" placeholder="Tên chủ đề"
                   style="margin-bottom:.7rem;max-width:360px;" />
            <p class="eyebrow">Tập từ của bài (theo thứ tự)</p>
            <div class="word-chips" style="margin-bottom:.5rem;">${working || '<span class="muted">Chưa chọn từ nào.</span>'}</div>
            <div class="lesson-search" style="margin-bottom:.5rem;">
                <input id="vocabSearch" class="lesson-input" placeholder="Tìm từ (vd: cat, màu)" value="${escapeHtml(searchQuery)}" />
                <button class="btn btn-outline btn-inline" data-action="search" type="button"><i data-lucide="search"></i><span>Tìm</span></button>
            </div>
            <div style="display:flex;gap:.35rem;flex-wrap:wrap;margin-bottom:.5rem;">${results}</div>
            <div style="display:flex;gap:.5rem;">
                <button class="btn btn-primary btn-inline" data-action="save-edit" data-lesson="${escapeHtml(lesson.lesson_id)}" type="button"><i data-lucide="check"></i><span>Lưu</span></button>
                <button class="btn btn-outline btn-inline" data-action="cancel-edit" type="button"><span>Hủy</span></button>
            </div>
        </div>`;
}

function renderPronunciationReport() {
    const words = _data.pron.words || [];
    return `
        <section class="surface" style="margin-bottom:1rem;">
            <div class="section-head"><h2>Phát âm cần luyện</h2></div>
            ${words.length ? `
                <div class="report-rows">
                    ${words.map(w => {
                        const band = pronBand(w.avg_accuracy);
                        return `<div class="report-row">
                            <span class="band ${band.cls}">${band.label}</span>
                            <strong>${escapeHtml(w.reference_word || '')}</strong>
                            <small class="muted">đọc ${w.attempts || 0} lần</small>
                        </div>`;
                    }).join('')}
                </div>` : '<p class="muted">Chưa có dữ liệu phát âm. Khi bé đọc theo trong bài, kết quả sẽ hiện ở đây.</p>'}
        </section>`;
}

function renderVocabularyReport() {
    const words = _data.vocab.words || [];
    return `
        <section class="surface">
            <div class="section-head"><h2>Từ bé hay quên nghĩa</h2></div>
            ${words.length ? `
                <div class="report-rows">
                    ${words.map(w => `
                        <div class="report-row">
                            <span class="band is-poor">Hay quên</span>
                            <strong>${escapeHtml(w.word)} <small>(${escapeHtml(w.meaning_vi || '')})</small></strong>
                            <small class="muted">${(w.meaning_wrong_count || 0) > 0 ? `sai nghĩa ${w.meaning_wrong_count} lần` : 'cần ôn lại'}</small>
                        </div>`).join('')}
                </div>` : '<p class="muted">Chưa ghi nhận từ nào bé hay quên nghĩa.</p>'}
        </section>`;
}

function bindRoot() {
    // CHỈ gắn vào gốc của chính màn này. Trước đây fallback về `appElement` — là div
    // #app TỒN TẠI VĨNH VIỄN — nên sau một lần lộ trình lỗi, handler này còn sống trên
    // mọi trang sau đó và cướp mất `[data-action]` của trang Live / Lộ trình Toán
    // (cả hai đều dùng data-action="back"), gây điều hướng hai lần.
    const root = document.getElementById('curriculumRoot');
    if (!root) return;
    root.addEventListener('click', onClick);

    const editorSearch = document.getElementById('vocabSearch');
    if (editorSearch) {
        editorSearch.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); captureEditorInputs(); runSearch(); }
        });
    }
    const builderSearch = document.getElementById('builderSearch');
    if (builderSearch) {
        builderSearch.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); captureEditorInputs(); runBuilderSearch(); }
        });
    }
    const templateSelect = document.getElementById('templateSelect');
    if (templateSelect) {
        templateSelect.addEventListener('change', (event) => {
            captureEditorInputs();
            loadTemplateIntoBuilder(event.target.value);
        });
    }
    document.getElementById('templateLevelFilter')?.addEventListener('change', (event) => {
        captureEditorInputs();
        templateLevelFilter = event.target.value;
        paint();
    });
}

async function onClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.getAttribute('data-action');
    const childId = state.currentChild.user_id;

    if (action === 'back') {
        navigateTo(paths.child(childId));
        return;
    }
    if (action === 'builder-search') {
        captureEditorInputs();
        await runBuilderSearch();
        return;
    }
    if (action === 'builder-add-word') {
        captureEditorInputs();
        const wordId = target.getAttribute('data-word');
        const word = builderResults.find(w => w.word_id === wordId);
        if (word && !builderWords.some(w => w.word_id === wordId)) {
            builderWords = [...builderWords, { word_id: word.word_id, word: word.word, meaning_vi: word.meaning_vi }];
        }
        paint();
        return;
    }
    if (action === 'builder-remove-word') {
        captureEditorInputs();
        const wordId = target.getAttribute('data-word');
        builderWords = builderWords.filter(w => w.word_id !== wordId);
        paint();
        return;
    }
    if (action === 'builder-reset') {
        resetBuilder();
        paint();
        return;
    }
    if (action === 'create-lesson') {
        captureEditorInputs();
        const title = (builderTitle || '').trim();
        if (!title) {
            showToast('Nhập tên chủ đề (hoặc chọn bài mẫu để lấy tên).', 'error');
            return;
        }
        if (!builderWords.length && !window.confirm('Chủ đề chưa có từ nào. Vẫn tạo bài rỗng?')) return;

        // Không sửa gì so với bài mẫu -> đi đường CLONE để backend giữ nguyên
        // level + topic gốc; có sửa -> tạo bài riêng với cấp ba mẹ chọn.
        // Trước đây luôn đi đường tự tạo và ép level='pre_a1', nên bài mẫu cấp a2
        // cũng hiện thành "Vỡ lòng".
        const plan = decideLessonCreate({
            template: builderTemplate,
            templateWordIds: builderTemplateWordIds,
            title,
            wordIds: builderWords.map(w => w.word_id),
            level: builderLevel,
        });
        await guard(() => (plan.mode === 'template'
            ? api.assignLessonTemplate(childId, plan.templateId)
            : api.createChildLesson(childId, plan)));
        await renderCurriculum();
        return;
    }

    if (action === 'move-up' || action === 'move-down') {
        captureEditorInputs();
        const lessonId = target.getAttribute('data-lesson');
        const steps = planReorder(_data.lessons, lessonId, action === 'move-up' ? 'up' : 'down');
        if (!steps) return;
        // TUẦN TỰ, không song song: backend đặt position thẳng, hai lệnh chạy cùng lúc
        // có thể để lại hai bài cùng position và thứ tự thành bấp bênh.
        await guard(async () => {
            for (const step of steps) {
                await api.updateChildLesson(childId, step.lesson_id, { position: step.position });
            }
        });
        await renderCurriculum();
        return;
    }
    if (action === 'remove-lesson') {
        const lessonId = target.getAttribute('data-lesson');
        if (!window.confirm('Xóa bài này khỏi lộ trình của bé?')) return;
        await guard(() => api.deleteChildLesson(childId, lessonId));
        await renderCurriculum();
        return;
    }
    if (action === 'edit-lesson') {
        const lessonId = target.getAttribute('data-lesson');
        const lesson = _data.lessons.find(l => l.lesson_id === lessonId);
        editorLessonId = lessonId;
        editWords = (lesson?.words || []).map(w => ({ ...w }));
        editTitle = lesson?.title || '';
        searchResults = [];
        searchQuery = '';
        paint();
        return;
    }
    if (action === 'cancel-edit') {
        editorLessonId = null;
        editWords = [];
        paint();
        return;
    }
    if (action === 'search') {
        captureEditorInputs();
        await runSearch();
        return;
    }
    if (action === 'add-word') {
        captureEditorInputs();
        const wordId = target.getAttribute('data-word');
        const word = searchResults.find(w => w.word_id === wordId);
        if (word && !editWords.some(w => w.word_id === wordId)) {
            editWords = [...editWords, { word_id: word.word_id, word: word.word, meaning_vi: word.meaning_vi }];
        }
        paint();
        return;
    }
    if (action === 'remove-word') {
        captureEditorInputs();
        const wordId = target.getAttribute('data-word');
        editWords = editWords.filter(w => w.word_id !== wordId);
        paint();
        return;
    }
    if (action === 'save-edit') {
        captureEditorInputs();
        const lessonId = target.getAttribute('data-lesson');
        const title = (editTitle || '').trim();
        await guard(() => api.updateChildLesson(childId, lessonId, {
            title: title || undefined,
            word_ids: editWords.map(w => w.word_id),
        }));
        await renderCurriculum();
        return;
    }
}

// Truyền cả topic + level: backend đã hỗ trợ từ lâu (parent_api.py:813-821), UI chỉ
// gửi mỗi `q` nên ba mẹ phải mò trong 1.969 từ bằng một ô tìm chữ.
async function runSearch() {
    try {
        searchResults = await api.searchVocabulary(searchQuery, searchTopicFilter, searchLevelFilter);
    } catch {
        searchResults = [];
    }
    paint();
}

async function runBuilderSearch() {
    try {
        builderResults = await api.searchVocabulary(builderQuery, searchTopicFilter, searchLevelFilter);
    } catch {
        builderResults = [];
    }
    paint();
}

async function loadTemplateIntoBuilder(lessonId) {
    // Chọn bài mẫu -> NẠP tập từ của mẫu vào builder (gộp, không trùng) + lấy tên nếu đang để trống.
    if (!lessonId) return;
    const tpl = _data.templates.find(t => t.lesson_id === lessonId);
    let words = [];
    try {
        words = await api.getTemplateWords(lessonId);
    } catch {
        words = [];
    }
    const existing = new Set(builderWords.map(w => w.word_id));
    for (const w of words) {
        if (!existing.has(w.word_id)) {
            builderWords.push({ word_id: w.word_id, word: w.word, meaning_vi: w.meaning_vi });
            existing.add(w.word_id);
        }
    }
    if (!builderTitle.trim() && tpl) builderTitle = tpl.title;
    // Nhớ bài mẫu gốc + tập từ gốc để lúc tạo còn biết ba mẹ có sửa gì không:
    // không sửa -> clone (giữ level+topic gốc), có sửa -> bài tự tạo.
    builderTemplate = tpl || null;
    builderTemplateWordIds = words.map(w => w.word_id);
    if (tpl?.level && LESSON_LEVEL_OPTIONS.some(o => o.value === tpl.level)) {
        builderLevel = tpl.level;
    }
    paint();
}

async function guard(fn) {
    try {
        await fn();
    } catch (error) {
        // showToast như phần còn lại của app. window.alert chặn cả luồng, không style
        // được, không dịch được — và làm màn này nói một thứ tiếng UI khác mọi màn khác.
        showToast(error.message || 'Thao tác thất bại.', 'error');
    }
}
