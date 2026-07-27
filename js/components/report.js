import { api } from '../api.js';
import { navigateTo, paths } from '../navigation.js';
import { state } from '../state.js';
import { appElement } from './auth.js';
import { escapeHtml, refreshIcons, formatLevel, labelCode, masteryBand, wordStrengthBand, pronBand } from '../utils.js';

const SUBJECTS = {
    english: { label: 'Tiếng Anh', className: 'english' },
    math: { label: 'Toán', className: 'math' },
};

// Bốn tab của Báo cáo dùng CHUNG một bộ dữ liệu, chỉ khác cách bày. Trước đây mỗi
// lần bấm tab là tải lại 6 request (getReport tự nó đã là 2) -> duyệt hết 4 tab tốn
// 24 request cho cùng một nội dung. Giữ theo bé; đổi bé là bỏ.
let reportCache = { childId: null, data: null };

export function clearReportCache() {
    reportCache = { childId: null, data: null };
}

export async function renderReport(activeTab = 'overview') {
    appElement.innerHTML = `<div class="loader"></div><p class="text-center">Đang tải báo cáo...</p>`;
    try {
        const uid = state.currentChild.user_id;
        if (reportCache.childId === uid && reportCache.data) {
            paintReport(activeTab, reportCache.data);
            return;
        }
        // Tải SONG SONG: tiến độ 2 môn + 2 báo cáo nghiệp vụ (phát âm / nhớ nghĩa) +
        // tiến độ lộ trình Anh + lộ trình Toán. Báo cáo phụ chỉ "tô thêm" — lỗi 1 nguồn
        // không làm hỏng cả màn (catch -> rỗng).
        const [report, pron, vocab, lessons, mathLevels] = await Promise.all([
            api.getReport(uid),
            api.getPronunciationReport(uid).catch(() => ({ words: [] })),
            api.getVocabularyReport(uid).catch(() => ({ words: [] })),
            api.getChildLessons(uid).catch(() => []),
            api.getMathRoadmap(uid).catch(() => []),
        ]);
        const data = {
            english: report.english || {},
            math: report.math || {},
            extra: {
                pron: pron?.words || [],
                vocab: vocab?.words || [],
                lessons: lessons || [],
                mathLevels: mathLevels || [],
            },
        };
        reportCache = { childId: uid, data };
        paintReport(activeTab, data);
    } catch (error) {
        appElement.innerHTML = `
            <main class="page-shell narrow">
                <div class="surface error-panel">
                    <h2>Không tải được báo cáo</h2>
                    <p>${escapeHtml(error.message)}</p>
                    <button id="backMenuBtn" class="btn btn-primary" data-path="${paths.child(state.currentChild.user_id)}" type="button">
                        <i data-lucide="arrow-left"></i>
                        <span>Quay lại</span>
                    </button>
                </div>
            </main>
        `;
        document.getElementById('backMenuBtn').addEventListener('click', (event) => navigateTo(event.currentTarget.getAttribute('data-path')));
        refreshIcons();
    }
}

function paintReport(activeTab, { english, math, extra }) {
    appElement.innerHTML = `
        <main class="page-shell">
            <header class="app-header simple">
                <div>
                    <p class="eyebrow">${escapeHtml(state.currentChild.full_name)}</p>
                    <h1>Báo cáo học tập</h1>
                </div>
                <button id="backMenuBtn" class="btn btn-outline btn-inline" data-path="${paths.child(state.currentChild.user_id)}" type="button">
                    <i data-lucide="x"></i>
                    <span>Đóng</span>
                </button>
            </header>

            <nav class="workspace-tabs report-tabs" aria-label="Báo cáo học tập">
                ${reportTabButton('overview', 'Tổng quan', activeTab, 'chart-column')}
                ${reportTabButton('english', 'Tiếng Anh', activeTab, 'languages')}
                ${reportTabButton('math', 'Toán', activeTab, 'calculator')}
                ${reportTabButton('history', 'Lịch sử', activeTab, 'history')}
            </nav>

            ${renderReportBody(activeTab, english, math, extra)}
        </main>
    `;

    document.getElementById('backMenuBtn').addEventListener('click', (event) => navigateTo(event.currentTarget.getAttribute('data-path')));
    document.querySelectorAll('[data-report-tab]').forEach(button => {
        button.addEventListener('click', () => navigateTo(button.getAttribute('data-path')));
    });
    refreshIcons();
    if (activeTab === 'overview') {
        renderLearningChart(english, math);
    }
}

function renderReportBody(activeTab, english, math, extra = {}) {
    if (activeTab === 'english') return renderSubjectTab('english', english, extra);
    if (activeTab === 'math') return renderSubjectTab('math', math, extra);
    if (activeTab === 'history') return renderHistoryTab(english, math);
    return renderOverviewTab(english, math);
}

function renderOverviewTab(english, math) {
    return `
        <section class="report-overview-grid">
            <article class="surface chart-panel">
                <div class="section-head">
                    <div>
                        <p class="eyebrow">Hôm nay so với cả tuần</p>
                        <h2>Nhịp tiến bộ</h2>
                    </div>
                </div>
                <div class="chart-wrap">
                    <canvas id="learningChart"></canvas>
                </div>
            </article>

            <article class="surface report-summary">
                <h2>Tổng quan môn học</h2>
                ${renderSubjectSummary('english', english)}
                ${renderSubjectSummary('math', math)}
            </article>

            <article class="surface report-summary">
                <h2>Đánh giá đầu vào</h2>
                ${renderPlacementRow('Tiếng Anh', english.placement)}
                ${renderPlacementRow('Toán', math.placement)}
            </article>

            <article class="surface report-summary">
                <h2>Nhận xét học tập</h2>
                ${renderInsightBlock('Tiếng Anh', english.learning_insights)}
                ${renderInsightBlock('Toán', math.learning_insights)}
            </article>

            <article class="surface report-summary wide">
                <h2>Gợi ý học tiếp</h2>
                <div class="recommendation-list compact-list">
                    ${[...tagRecommendations('english', english.recommendations), ...tagRecommendations('math', math.recommendations)].slice(0, 8).map(renderRecommendationRow).join('') || '<p class="muted compact">Chưa có gợi ý mới.</p>'}
                </div>
            </article>
        </section>
    `;
}

function renderSubjectTab(subject, data, extra = {}) {
    const meta = SUBJECTS[subject];
    return `
        <section class="subject-report-grid">
            <article class="surface subject-hero ${meta.className}">
                <div class="section-head">
                    <div>
                        <p class="eyebrow">${meta.label}</p>
                        <h2>Cấp độ ${formatLevel(data?.level_info?.current_level)}</h2>
                    </div>
                </div>
                <div class="metric-strip">
                    <div><strong>${data?.level_info?.streak_days || 0}</strong><span>ngày liên tiếp</span></div>
                    <div><strong>${data?.daily_summary?.attempts?.answered_attempts || 0}</strong><span>lượt làm hôm nay</span></div>
                    <div><strong>${data?.daily_summary?.attempts?.correct_attempts || 0}</strong><span>câu đúng hôm nay</span></div>
                </div>
                ${subject === 'math' ? renderCurrentMathLevel(extra.mathLevels) : renderPlacementBox(data?.placement)}
            </article>

            <article class="surface">
                <h2>Bé làm tốt phần nào</h2>
                ${renderSkillMastery(data?.skill_mastery || [])}
            </article>

            <article class="surface">
                <h2>${subject === 'english' ? 'Kho từ cần ôn' : 'Lỗi Toán hay gặp'}</h2>
                ${subject === 'english' ? renderWordBank(data?.word_bank) : renderMisconceptions(data?.misconceptions || [])}
            </article>

            ${subject === 'english' ? renderLessonRoadmapProgress(extra.lessons) : ''}
            ${subject === 'english' ? renderPronunciationReport(extra.pron) : ''}
            ${subject === 'english' ? renderVocabularyReport(extra.vocab) : ''}

            <article class="surface">
                <h2>Gợi ý từ hệ thống</h2>
                <div class="recommendation-list compact-list">
                    ${(data?.recommendations || []).map(item => renderRecommendationRow({ ...item, subject })).join('') || '<p class="muted compact">Chưa có gợi ý mới.</p>'}
                </div>
            </article>
        </section>
    `;
}

// Lộ trình Toán hệ thống: nêu cấp bé ĐANG học (đồng bộ tab "Lộ trình Toán").
function renderCurrentMathLevel(levels = []) {
    const active = (levels || []).find(lvl => lvl.status === 'active');
    if (!active) {
        const started = (levels || []).some(lvl => lvl.status === 'passed');
        return `<div class="subject-note"><p>${started
            ? 'Bé đã hoàn thành các cấp đầu. Mở tab Lộ trình Toán để xem chi tiết.'
            : 'Bé chưa bắt đầu Toán. Sau buổi học đầu, hệ thống kiểm tra đầu vào và xếp cấp phù hợp.'}</p></div>`;
    }
    const order = Number(active.position ?? 0) + 1;
    return `<div class="subject-note"><p><strong>Đang học — Cấp ${order}: ${escapeHtml(active.title || '')}.</strong> Cấp độ Toán do hệ thống điều chỉnh theo tiến độ của bé.</p></div>`;
}

// Tiến độ lộ trình Tiếng Anh: mỗi bài "Đã thuộc X/Y từ" (đồng bộ tab "Lộ trình Anh").
function renderLessonRoadmapProgress(lessons = []) {
    if (!lessons || !lessons.length) {
        return `
            <article class="surface">
                <h2>Tiến độ lộ trình Tiếng Anh</h2>
                <p class="muted compact">Bé chưa có bài học nào. Vào tab "Lộ trình Anh" để thêm chủ đề cho bé.</p>
            </article>`;
    }
    return `
        <article class="surface">
            <h2>Tiến độ lộ trình Tiếng Anh</h2>
            <div class="report-rows">
                ${lessons.slice(0, 12).map(lesson => {
                    const total = lesson.total || 0;
                    const learned = lesson.learned || 0;
                    const pct = total ? Math.round((learned * 100) / total) : 0;
                    const band = total && learned >= total ? 'is-done' : (learned > 0 ? 'is-learning' : 'is-new');
                    return `
                        <div class="report-row">
                            <span class="band ${band}">${total && learned >= total ? 'Hoàn thành' : (learned > 0 ? 'Đang học' : 'Chưa học')}</span>
                            <strong>${escapeHtml(lesson.title || 'Bài học')}</strong>
                            ${total ? `<div class="lesson-progress-bar" style="max-width:120px;"><span style="width:${pct}%"></span></div><small class="muted">${learned}/${total} từ</small>` : '<small class="muted">chưa có từ</small>'}
                        </div>`;
                }).join('')}
            </div>
        </article>`;
}

// Báo cáo điểm yếu phát âm (report-only). Đồng bộ với màn "Lộ trình Anh".
function renderPronunciationReport(words = []) {
    return `
        <article class="surface">
            <h2>Phát âm cần luyện</h2>
            ${(words && words.length) ? `
                <div class="report-rows">
                    ${words.slice(0, 12).map(w => {
                        const band = pronBand(w.avg_accuracy);
                        return `<div class="report-row">
                            <span class="band ${band.cls}">${band.label}</span>
                            <strong>${escapeHtml(w.reference_word || '')}</strong>
                            <small class="muted">đọc ${w.attempts || 0} lần</small>
                        </div>`;
                    }).join('')}
                </div>` : '<p class="muted compact">Chưa có dữ liệu phát âm. Khi bé đọc theo trong bài, kết quả sẽ hiện ở đây.</p>'}
        </article>`;
}

// Báo cáo từ bé hay quên nghĩa (sai nhiều ở câu đố nghĩa / điểm ghi nhớ thấp).
function renderVocabularyReport(words = []) {
    return `
        <article class="surface">
            <h2>Từ bé hay quên nghĩa</h2>
            ${(words && words.length) ? `
                <div class="report-rows">
                    ${words.slice(0, 12).map(w => `
                        <div class="report-row">
                            <span class="band is-poor">Hay quên</span>
                            <strong>${escapeHtml(w.word || '')} <small>(${escapeHtml(w.meaning_vi || '')})</small></strong>
                            <small class="muted">${(w.meaning_wrong_count || 0) > 0 ? `sai nghĩa ${w.meaning_wrong_count} lần` : 'cần ôn lại'}</small>
                        </div>`).join('')}
                </div>` : '<p class="muted compact">Chưa ghi nhận từ nào bé hay quên nghĩa.</p>'}
        </article>`;
}

function renderHistoryTab(english, math) {
    const rows = buildHistoryRows(english, math).slice(0, 24);

    return `
        <section class="surface history-panel">
            <div class="section-head">
                <div>
                    <p class="eyebrow">Lịch sử</p>
                    <h2>Hoạt động gần đây</h2>
                </div>
            </div>
            <div class="history-list">
                ${rows.length ? rows.map(row => `
                    <div class="history-row ${escapeHtml(row.subject)}">
                        <div>
                            <strong>${escapeHtml(row.title)}</strong>
                            <p>${escapeHtml(SUBJECTS[row.subject]?.label || row.subject)} · ${escapeHtml(row.detail || 'Hoạt động học')}</p>
                            ${row.studentAnswer ? `<p class="muted compact">Bé trả lời: <strong>${escapeHtml(row.studentAnswer)}</strong>${
                                row.correct === false && row.expectedAnswer
                                    ? ` · đáp án đúng: <strong>${escapeHtml(row.expectedAnswer)}</strong>`
                                    : ''
                            }</p>` : ''}
                        </div>
                        <div class="history-score">
                            ${row.score === null || row.score === undefined ? '' : `<strong>${escapeHtml(row.score)}</strong>`}
                            <small>${formatDate(row.date)}</small>
                        </div>
                    </div>
                `).join('') : '<p class="muted compact">Chưa có lịch sử học.</p>'}
            </div>
        </section>
    `;
}

function renderSubjectSummary(subject, data) {
    const meta = SUBJECTS[subject];
    const attempts = data?.daily_summary?.attempts || {};
    return `
        <div class="summary-row ${meta.className}">
            <div>
                <strong>${meta.label}</strong>
                <p>Cấp độ ${formatLevel(data?.level_info?.current_level)} · chuỗi ${data?.level_info?.streak_days || 0} ngày</p>
            </div>
            <div class="summary-numbers">
                <span>${attempts.answered_attempts || 0} lượt làm</span>
                <span>${attempts.correct_attempts || 0} đúng</span>
            </div>
        </div>
    `;
}

function renderPlacementRow(label, placement = {}) {
    // Môn không có đánh giá đầu vào (backend trả not_applicable, VD Tiếng Anh
    // vào thẳng học từ vựng) -> ghi rõ thay vì treo "Đang chờ" vĩnh viễn.
    if (placement?.status === 'not_applicable') {
        return `
        <div class="summary-row">
            <div>
                <strong>${escapeHtml(label)}</strong>
                <p>Không cần đánh giá đầu vào — bé vào thẳng học từ vựng theo lộ trình</p>
            </div>
            <span class="status-chip muted-chip">
                <i data-lucide="minus"></i>
                <span>Không áp dụng</span>
            </span>
        </div>
    `;
    }
    const completed = placement?.status === 'completed';
    return `
        <div class="summary-row">
            <div>
                <strong>${escapeHtml(label)}</strong>
                <p>${completed ? `Đề xuất cấp độ ${formatLevel(placement.recommended_level)}` : 'Chưa hoàn tất đánh giá đầu vào'}</p>
            </div>
            <span class="status-chip ${completed ? 'ok' : 'warning'}">
                <i data-lucide="${completed ? 'circle-check' : 'hourglass'}"></i>
                <span>${completed ? 'Đã đánh giá' : 'Đang chờ'}</span>
            </span>
        </div>
    `;
}

function renderPlacementBox(placement = {}) {
    if (placement?.status === 'not_applicable') {
        return '<div class="subject-note"><p>Tiếng Anh không cần đánh giá đầu vào — bé vào thẳng học từ vựng theo lộ trình.</p></div>';
    }
    if (placement?.status !== 'completed') {
        return '<div class="subject-note"><p>Đánh giá đầu vào đang chờ hoàn tất.</p></div>';
    }
    return `
        <div class="subject-note">
            <p>Đã đánh giá đầu vào, đề xuất cấp độ ${formatLevel(placement.recommended_level)}.</p>
        </div>
    `;
}

function renderInsightBlock(label, insights = {}) {
    const actions = (insights.next_actions || []).slice(0, 2);
    return `
        <div class="insight-block">
            <strong>${escapeHtml(label)}</strong>
            <p>${escapeHtml(insights.summary || 'Chưa có nhận xét mới.')}</p>
            ${actions.length ? `<div class="signal-list inline">${actions.map(item => `<span>${escapeHtml(labelCode(item.label || item.type || 'Ôn tập'))}</span>`).join('')}</div>` : ''}
        </div>
    `;
}

function renderSkillMastery(items) {
    if (!items.length) return '<p class="muted compact">Chưa có dữ liệu skill mastery.</p>';
    return `
        <div class="data-table">
            ${items.slice(0, 12).map(item => `
                <div class="data-row">
                    <span>${escapeHtml(labelCode(item.skill_id || 'skill'))}</span>
                    <span class="band ${masteryBand(item.mastery_score).cls}">${masteryBand(item.mastery_score).label}</span>
                </div>
            `).join('')}
        </div>
    `;
}

function renderWordBank(wordBank = {}) {
    const summary = wordBank.summary || {};
    const dueWords = wordBank.due_words || [];
    return `
        <div class="metric-strip">
            <div><strong>${summary.total_words || 0}</strong><span>tổng từ</span></div>
            <div><strong>${summary.weak_words || 0}</strong><span>từ yếu</span></div>
            <div><strong>${summary.due_words || 0}</strong><span>đến hạn</span></div>
        </div>
        <div class="data-table">
            ${dueWords.length ? dueWords.slice(0, 10).map(word => `
                <div class="data-row">
                    <span>${escapeHtml(word.word || '')}<small>${escapeHtml(word.meaning_vi || '')}</small></span>
                    <span class="band ${wordStrengthBand(word.strength_score).cls}">${wordStrengthBand(word.strength_score).label}</span>
                </div>
            `).join('') : '<p class="muted compact">Chưa có từ cần ôn.</p>'}
        </div>
    `;
}

function renderMisconceptions(items) {
    if (!items.length) return '<p class="muted compact">Chưa có lỗi Toán lặp lại.</p>';
    return `
        <div class="data-table">
            ${items.slice(0, 10).map(item => `
                <div class="data-row">
                    <span>${escapeHtml(labelCode(item.error_type || 'unknown'))}<small>${escapeHtml(labelCode(item.skill_id || 'general'))}</small></span>
                    <strong>${item.count || 0} lần</strong>
                </div>
            `).join('')}
        </div>
    `;
}

function renderRecommendationRow(item) {
    return `
        <div class="recommendation-row">
            <div>
                <strong>${escapeHtml(labelCode(item.label || item.title || item.type || 'Bài học'))}</strong>
                <p>${escapeHtml(SUBJECTS[item.subject]?.label || item.subject || 'Học tập')} · ${reasonLabel(item.reason)}</p>
            </div>
            <span class="priority ${escapeHtml(item.priority || 'normal')}">${priorityLabel(item.priority)}</span>
        </div>
    `;
}

function renderLearningChart(english, math) {
    const canvas = document.getElementById('learningChart');
    if (!canvas || !window.Chart) return;
    if (window.sonicParentReportChart) {
        window.sonicParentReportChart.destroy();
    }
    // D2: so sánh HÔM NAY vs TUẦN NÀY cho từng môn (dùng daily_summary + weekly_summary
    // đã có sẵn trong báo cáo — không cần endpoint backend mới).
    const enDay = english?.daily_summary?.attempts || {};
    const enWeek = english?.weekly_summary?.attempts || {};
    const mathDay = math?.daily_summary?.attempts || {};
    const mathWeek = math?.weekly_summary?.attempts || {};

    window.sonicParentReportChart = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels: ['Lượt làm · Anh', 'Lượt làm · Toán', 'Câu đúng · Anh', 'Câu đúng · Toán'],
            datasets: [
                {
                    label: 'Hôm nay',
                    data: [
                        enDay.answered_attempts || 0,
                        mathDay.answered_attempts || 0,
                        enDay.correct_attempts || 0,
                        mathDay.correct_attempts || 0,
                    ],
                    backgroundColor: 'rgba(37, 99, 235, 0.78)',
                    borderRadius: 4,
                },
                {
                    label: 'Tuần này',
                    data: [
                        enWeek.answered_attempts || 0,
                        mathWeek.answered_attempts || 0,
                        enWeek.correct_attempts || 0,
                        mathWeek.correct_attempts || 0,
                    ],
                    backgroundColor: 'rgba(148, 163, 184, 0.6)',
                    borderRadius: 4,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true },
            },
            plugins: {
                legend: { position: 'bottom' },
            },
        },
    });
}

function historyRows(subject, data) {
    const attempts = (data?.recent_attempts || []).map(item => ({
        subject,
        title: item.prompt_text || labelCode(item.activity_type) || 'Lượt làm',
        detail: item.correct === true ? 'Đúng' : item.correct === false ? 'Cần ôn' : statusLabel(item.status || 'Lượt làm'),
        score: item.score,
        date: item.answered_at || item.created_at,
        // Backend trả sẵn 3 trường này (parent_crud.py:355-357) mà màn này từng bỏ đi.
        // "Con trả lời gì mà sai?" là câu ba mẹ hỏi nhiều nhất — dữ liệu có sẵn,
        // chỉ thiếu chỗ hiển thị.
        studentAnswer: item.student_answer ?? null,
        expectedAnswer: item.expected_answer ?? null,
        correct: item.correct ?? null,
        activityLabel: labelCode(item.activity_type),
    }));
    const activities = (data?.recent_activities || []).map(item => ({
        subject,
        title: item.topic || labelCode(item.activity_type) || 'Hoạt động',
        // labelCode chứ không phải mã thô: sau khi backend đổi nhãn
        // `story` -> `listening_short` (commit 7fe5461), chỗ này in đúng chữ
        // "listening_short" ra cho ba mẹ đọc.
        detail: labelCode(item.activity_type) || formatLevel(item.level) || 'Hoạt động học',
        score: item.score,
        date: item.completed_at,
        studentAnswer: null,
        expectedAnswer: null,
        correct: null,
        activityLabel: labelCode(item.activity_type),
    }));
    return [...attempts, ...activities];
}

/** Gộp lịch sử hai môn, mới nhất lên trước (hàm THUẦN, để test được). */
export function buildHistoryRows(english, math) {
    return [
        ...historyRows('english', english),
        ...historyRows('math', math),
    ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

function tagRecommendations(subject, items = []) {
    return items.map(item => ({ ...item, subject }));
}

function reportTabButton(tab, label, activeTab, icon) {
    return `<button class="tab-button ${tab === activeTab ? 'active' : ''}" data-report-tab="${tab}" data-path="${paths.report(state.currentChild.user_id, tab)}" type="button"><i data-lucide="${escapeHtml(icon)}"></i><span>${escapeHtml(label)}</span></button>`;
}

function priorityLabel(priority = 'normal') {
    return {
        high: 'Cao',
        medium: 'Vừa',
        normal: 'Bình thường',
        low: 'Thấp',
    }[priority] || 'Bình thường';
}

function reasonLabel(reason = '') {
    return {
        weak_or_due_word: 'Từ cần ôn hoặc đến hạn',
        repeated_math_error: 'Lỗi Toán lặp lại',
        low_mastery_or_due_skill: 'Kỹ năng yếu hoặc đến hạn',
        continue_current_level: 'Tiếp tục level hiện tại',
        repair_repeated_misconception: 'Sửa lỗi hiểu nhầm lặp lại',
    }[reason] || escapeHtml(reason || 'Theo tiến độ hiện tại');
}

function formatDate(value) {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('vi-VN');
}

function statusLabel(value) {
    const labels = {
        pending: 'đang chờ',
        answered: 'đã trả lời',
        completed: 'đã hoàn tất',
        skipped: 'đã bỏ qua',
    };
    return labels[String(value || '').toLowerCase()] || String(value || 'Lượt làm');
}
