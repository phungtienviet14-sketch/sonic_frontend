// Origin backend (không kèm /api/parents) — testChat.js dựng URL WebSocket từ đây.
export const API_ORIGIN = (import.meta.env && import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL : 'http://localhost:8000');
const API_BASE = API_ORIGIN + '/api/parents';
const API_LOG_PREFIX = '[Sonic cho ba mẹ][API]';

// ============================================================================
// Ràng buộc nhập liệu — SOI GƯƠNG sonic_backend, backend là chuẩn.
// Gom một nguồn vì trước đây mỗi form tự đặt min/max rồi lệch nhau: form Thêm bé
// chặn ở 15 tuổi trong khi form Sửa bé cho 18, ô số phút cho tới 1000 trong khi
// backend chỉ nhận 600 -> ba mẹ ăn 422 một cách vô ích.
// Đổi ở đây khi và chỉ khi app/api/parent_api.py đổi.
// ============================================================================
export const BACKEND_LIMITS = {
    registerPassword: { min: 8, max: 128 },   // ParentRegister.password  parent_api.py:309
    changePassword: { min: 6, max: 100 },     // ChangePassword.new_password  parent_api.py:350
    dailyLimitMinutes: { min: 5, max: 600 },  // TeachingConfigUpdate  parent_api.py:369
    childAge: { min: 1, max: 18 },            // ChildCreate/ChildUpdate.age  parent_api.py:339
    customInstructions: { max: 1500 },        // english/math_custom_instructions  parent_api.py:360,367
    fullName: { max: 100 },                   // full_name  parent_api.py:338
    childNote: { max: 500 },                  // ChildUpdate.weak_points  parent_api.py:345
};

// Tên trường của backend -> nhãn ba mẹ đọc hiểu. Thiếu trường nào thì rơi về
// nhánh "chung chung" bên dưới chứ không bao giờ để lộ tên cột ra màn hình.
const FIELD_LABELS = {
    email: 'Email',
    password: 'Mật khẩu',
    confirm_password: 'Xác nhận mật khẩu',
    current_password: 'Mật khẩu hiện tại',
    new_password: 'Mật khẩu mới',
    full_name: 'Họ tên',
    phone: 'Số điện thoại',
    age: 'Tuổi của bé',
    weak_points: 'Ghi chú cho robot',
    daily_limit_minutes: 'Số phút mỗi ngày',
    english_custom_instructions: 'Hướng dẫn riêng Tiếng Anh',
    math_custom_instructions: 'Hướng dẫn riêng Toán',
    english_level: 'Cấp độ Tiếng Anh',
    math_level: 'Cấp độ Toán',
    title: 'Tên chủ đề',
    word_ids: 'Tập từ',
    level: 'Cấp độ',
    daily_cap_vnd: 'Trần chi tiêu mỗi ngày',
    consent_version: 'Phiên bản cam kết',
    audio_base64: 'Dữ liệu ghi âm',
};

// Pydantic v2 trả `type` + `ctx` có cấu trúc; dịch được thì dịch, không thì dùng
// `msg` gốc. Cố ý KHÔNG cố dịch mọi mã — thà một câu tiếng Anh còn hơn một câu
// tiếng Việt đoán sai.
function describeValidationIssue(issue) {
    const ctx = issue?.ctx || {};
    switch (issue?.type) {
        case 'missing':
            return 'chưa nhập';
        case 'string_too_short':
            return `cần ít nhất ${ctx.min_length} ký tự`;
        case 'string_too_long':
            return `tối đa ${ctx.max_length} ký tự`;
        case 'greater_than_equal':
            return `phải từ ${ctx.ge} trở lên`;
        case 'less_than_equal':
            return `tối đa là ${ctx.le}`;
        case 'value_error':
        case 'string_pattern_mismatch':
            return issue.msg || 'không hợp lệ';
        default:
            return issue?.msg || 'không hợp lệ';
    }
}

/**
 * Dựng câu lỗi ĐỌC ĐƯỢC từ payload lỗi của backend.
 *
 * Vì sao cần: sonic_backend không đăng ký exception_handler nào, nên lỗi 422 về
 * đúng dạng mặc định của FastAPI — `detail` là MỘT MẢNG object. Chỗ cũ làm
 * `new Error(data.detail || ...)` khiến mảng bị ép chuỗi thành "[object Object]"
 * và ba mẹ nhận đúng dòng chữ đó. Cấm sửa backend trong đợt này nên frontend tự bóc.
 */
export function readApiError(data, fallback = 'Không gọi được máy chủ. Thử lại giúp mình nhé.') {
    if (!data) return fallback;

    const detail = data.detail;

    if (typeof detail === 'string' && detail.trim()) return detail;

    if (Array.isArray(detail) && detail.length) {
        const lines = detail.map((issue) => {
            // loc = ["body", "<field>"] hoặc ["body", "<field>", <index>]; lấy phần tử
            // cuối cùng là chuỗi làm tên trường.
            const loc = Array.isArray(issue?.loc) ? issue.loc : [];
            const fieldKey = [...loc].reverse().find((part) => typeof part === 'string' && part !== 'body');
            const label = FIELD_LABELS[fieldKey];
            const reason = describeValidationIssue(issue);
            if (label) return `${label}: ${reason}`;
            // Không biết trường -> vẫn phải ra câu đọc được, không lộ tên cột.
            return `Dữ liệu gửi lên chưa hợp lệ (${reason})`;
        });
        return [...new Set(lines)].join('. ');
    }

    if (typeof data.error === 'string' && data.error.trim()) return data.error;
    if (typeof data.message === 'string' && data.message.trim()) return data.message;

    return fallback;
}

function sanitizeRequestBody(body) {
    if (!body) return null;
    try {
        const parsed = typeof body === 'string' ? JSON.parse(body) : body;
        return Object.fromEntries(
            Object.entries(parsed).map(([key, value]) => {
                if (['password', 'confirm_password', 'token', 'accessToken'].includes(key)) {
                    return [key, value ? '[hidden]' : value];
                }
                return [key, value];
            })
        );
    } catch {
        return '[không đọc được dữ liệu gửi đi]';
    }
}

function logApi(step, details = {}) {
    console.log(API_LOG_PREFIX, step, {
        time: new Date().toISOString(),
        ...details,
    });
}

function logApiError(step, error, details = {}) {
    console.error(API_LOG_PREFIX, step, {
        time: new Date().toISOString(),
        message: error?.message || String(error),
        ...details,
    });
}

export const api = {
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('token');
        const headers = {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        };

        const config = {
            ...options,
            headers: {
                ...headers,
                ...options.headers,
            },
        };

        try {
            logApi('Bắt đầu gọi API', {
                endpoint,
                method: config.method || 'GET',
                apiBase: API_BASE,
                hasAuthToken: Boolean(token),
                body: sanitizeRequestBody(config.body),
            });
            const response = await fetch(`${API_BASE}${endpoint}`, config);
            const data = await response.json();

            if (!response.ok) {
                const requestError = new Error(readApiError(data, response.statusText));
                requestError.status = response.status;
                requestError.endpoint = endpoint;
                requestError.response = data;
                logApiError('Gọi API thất bại', requestError, {
                    endpoint,
                    status: response.status,
                    response: data,
                });
                if (response.status === 401) {
                    localStorage.removeItem('token');
                    window.location.reload();
                }
                throw requestError;
            }
            logApi('Gọi API thành công', {
                endpoint,
                status: response.status,
            });
            return data;
        } catch (error) {
            logApiError('Lỗi khi gọi API', error, { endpoint });
            throw error;
        }
    },

    login(email, password) {
        return this.request('/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
    },

    register(parentData) {
        return this.request('/register', {
            method: 'POST',
            body: JSON.stringify(parentData),
        });
    },

    socialLogin(provider, token) {
        logApi('Chuẩn bị đăng nhập mạng xã hội', {
            provider,
            hasProviderToken: Boolean(token),
            providerTokenLength: token ? token.length : 0,
        });
        return this.request('/social-login', {
            method: 'POST',
            body: JSON.stringify({ provider, token }),
        });
    },

    async getChildren() {
        const data = await this.request('/children');
        return data.children || [];
    },

    addChild(childData) {
        return this.request('/children', {
            method: 'POST',
            body: JSON.stringify(childData),
        });
    },

    updateChild(userId, childData) {
        return this.request(`/children/${userId}`, {
            method: 'PUT',
            body: JSON.stringify(childData),
        });
    },

    deleteChild(userId) {
        return this.request(`/children/${userId}`, { method: 'DELETE' });
    },

    getMe() {
        return this.request('/me');
    },

    changePassword(currentPassword, newPassword) {
        return this.request('/me/change-password', {
            method: 'POST',
            body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
        });
    },

    async getReport(userId) {
        try {
            // Hai môn độc lập -> tải SONG SONG (trước đây tuần tự, gấp đôi thời gian chờ).
            const [english, math] = await Promise.all([
                this.request(`/children/${userId}/progress/english`),
                this.request(`/children/${userId}/progress/math`),
            ]);
            return { english, math };
        } catch (error) {
            console.error('Lỗi tải báo cáo:', error);
            throw error;
        }
    },

    getOverview(userId) {
        return this.request(`/children/${userId}/overview`);
    },

    getTeachingConfig(userId) {
        return this.request(`/children/${userId}/teaching-config`);
    },

    updateTeachingConfig(userId, config) {
        return this.request(`/children/${userId}/teaching-config`, {
            method: 'PUT',
            body: JSON.stringify(config),
        });
    },

    // GĐ4a — Trí nhớ dài hạn theo bé
    getChildMemory(userId) {
        return this.request(`/children/${userId}/memory`);
    },

    deleteChildMemory(userId) {
        return this.request(`/children/${userId}/memory`, { method: 'DELETE' });
    },

    // GĐ4b — Voiceprint (dữ liệu sinh trắc học; Luật BVDLCN 2025 + NĐ 356/2025)
    getVoiceprintStatus(userId) {
        return this.request(`/children/${userId}/voiceprint`);
    },

    // --- Gói Live (cao cấp, trả theo mức dùng) ---
    // Ví ở cấp ba mẹ (dùng chung cho các con); bật/tắt ở cấp từng bé.
    // Tiền: backend trả cả *_micros (số nguyên, để tính) lẫn *_vnd (để hiển thị).
    // Web CHỈ hiển thị — mọi việc chặn đều do backend quyết, đừng tin phía này.
    getLiveWallet() {
        return this.request('/live/wallet');
    },

    getLiveUsage() {
        return this.request('/live/usage');
    },

    getLiveTopups() {
        return this.request('/live/topups');
    },

    getChildLiveAccess(userId) {
        return this.request(`/children/${userId}/live`);
    },

    setChildLiveAccess(userId, { enabled, daily_cap_vnd = null }) {
        return this.request(`/children/${userId}/live`, {
            method: 'PUT',
            body: JSON.stringify({ enabled, daily_cap_vnd }),
        });
    },

    getVoiceprintConsentText(userId) {
        return this.request(`/children/${userId}/voiceprint/consent-text`);
    },

    grantVoiceprintConsent(userId, consentVersion, childAssentAttested = false) {
        return this.request(`/children/${userId}/voiceprint/consent`, {
            method: 'POST',
            body: JSON.stringify({
                consent_version: consentVersion,
                agreed: true,
                child_assent_attested: childAssentAttested,
            }),
        });
    },

    revokeVoiceprintConsent(userId) {
        return this.request(`/children/${userId}/voiceprint/consent`, { method: 'DELETE' });
    },

    // Ghi mẫu giọng bé từ trình duyệt (MediaRecorder) — gửi data URL base64,
    // backend decode + trích đặc trưng CỤC BỘ, không lưu audio gốc.
    enrollVoiceprintAudio(userId, audioBase64, mimeType = 'audio/webm') {
        return this.request(`/children/${userId}/voiceprint/enroll-audio`, {
            method: 'POST',
            body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType }),
        });
    },

    deleteVoiceprint(userId) {
        return this.request(`/children/${userId}/voiceprint`, { method: 'DELETE' });
    },

    // GĐ-Lesson — lộ trình bài học English có kiểm soát + báo cáo phát âm / nhớ nghĩa
    async getChildLessons(userId) {
        const data = await this.request(`/children/${userId}/lessons`);
        return data.lessons || [];
    },

    // GĐ-Lesson Toán — lộ trình Toán theo level (CHỈ XEM; hệ thống kiểm soát, ba mẹ không sửa).
    async getMathRoadmap(userId) {
        const data = await this.request(`/children/${userId}/math-roadmap`);
        return data.levels || [];
    },

    async getLessonTemplates(level) {
        const qs = level ? `?subject=english&level=${encodeURIComponent(level)}` : '?subject=english';
        const data = await this.request(`/lessons/templates${qs}`);
        return data.templates || [];
    },

    async getTemplateWords(lessonId) {
        const data = await this.request(`/lessons/templates/${lessonId}/words`);
        return data.words || [];
    },

    async searchVocabulary(q = '', topic = '', level = '') {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (topic) params.set('topic', topic);
        if (level) params.set('level', level);
        const qs = params.toString();
        const data = await this.request(`/vocabulary${qs ? `?${qs}` : ''}`);
        return data.words || [];
    },

    assignLessonTemplate(userId, templateId) {
        return this.request(`/children/${userId}/lessons`, {
            method: 'POST',
            body: JSON.stringify({ template_id: templateId }),
        });
    },

    createChildLesson(userId, { title, level, topic, word_ids }) {
        return this.request(`/children/${userId}/lessons`, {
            method: 'POST',
            body: JSON.stringify({ title, level, topic, word_ids }),
        });
    },

    updateChildLesson(userId, lessonId, payload) {
        return this.request(`/children/${userId}/lessons/${lessonId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
    },

    deleteChildLesson(userId, lessonId) {
        return this.request(`/children/${userId}/lessons/${lessonId}`, { method: 'DELETE' });
    },

    getPronunciationReport(userId) {
        return this.request(`/children/${userId}/reports/pronunciation`);
    },

    getVocabularyReport(userId) {
        return this.request(`/children/${userId}/reports/vocabulary`);
    },
};
