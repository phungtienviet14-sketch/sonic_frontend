// Trò chuyện thử ("robot ảo") — ba mẹ test toàn tuyến học KHÔNG cần phần cứng.
// Nối WS /api/parents/test-chat/ws (backend bật WEB_TEST_CHAT_ENABLED): gõ text hoặc
// GIỮ nút micro để nói; robot trả lời TỪNG câu kèm audio WAV (đúng giọng robot thật).
// Message 2 phía: xem sonic_backend/docs/web_test_chat.md.
import { API_ORIGIN } from '../api.js';
import { navigateTo, paths } from '../navigation.js';
import { state } from '../state.js';
import { appElement } from './auth.js';
import { escapeHtml, refreshIcons, showToast } from '../utils.js';

// Phiên đang mở (module-level để đóng sạch khi rời trang — router chỉ thay innerHTML).
const session = {
    socket: null,
    recorder: null,
    stream: null,
    audioEl: null,
    audioQueue: [],
    cleanupBound: null,
};

export function renderTestChat() {
    cleanupSession();
    const child = state.currentChild;

    appElement.innerHTML = `
        <main class="page-shell narrow">
            <div class="surface">
                <div class="page-heading">
                    <button id="backBtn" class="btn btn-outline btn-inline" data-path="${paths.child(child.user_id)}" type="button">
                        <i data-lucide="arrow-left"></i>
                        <span>Quay lại</span>
                    </button>
                    <div>
                        <h2><i data-lucide="message-circle"></i> Trò chuyện thử với ${escapeHtml(child.full_name || 'bé')}</h2>
                        <p class="muted">Test robot ảo — đi đúng đường robot thật, không cần phần cứng.
                        Đừng mở khi robot của bé đang online.</p>
                    </div>
                </div>

                <div id="robotScreen" class="robot-screen" data-state="connecting" aria-hidden="true">
                    <div class="robot-lcd">
                        <svg class="robot-face" viewBox="0 0 220 200" xmlns="http://www.w3.org/2000/svg">
                            <line class="robot-antenna-stem" x1="110" y1="30" x2="110" y2="9"/>
                            <circle class="robot-antenna-light" cx="110" cy="8" r="6"/>
                            <rect class="robot-head" x="34" y="32" width="152" height="140" rx="36"/>
                            <g class="robot-eyes">
                                <ellipse class="robot-eye" cx="86" cy="96" rx="14" ry="19"/>
                                <ellipse class="robot-eye" cx="134" cy="96" rx="14" ry="19"/>
                            </g>
                            <rect class="robot-mouth" x="90" y="132" width="40" height="11" rx="6"/>
                            <g class="robot-think">
                                <circle class="dot d1" cx="150" cy="60" r="4.5"/>
                                <circle class="dot d2" cx="165" cy="54" r="4.5"/>
                                <circle class="dot d3" cx="180" cy="48" r="4.5"/>
                            </g>
                        </svg>
                    </div>
                </div>

                <div id="chatStatus" class="chat-status"><i data-lucide="loader"></i><span>Đang mở phiên robot ảo...</span></div>
                <div id="chatLog" class="chat-log" aria-live="polite"></div>

                <div class="chat-controls">
                    <input id="chatInput" type="text" maxlength="500" placeholder="Gõ lời của bé... (Enter để gửi)" autocomplete="off" disabled />
                    <button id="sendBtn" class="btn btn-primary btn-inline" type="button" disabled>
                        <i data-lucide="send"></i><span>Gửi</span>
                    </button>
                    <button id="talkBtn" class="btn btn-outline btn-inline talk-btn" type="button" disabled>
                        <i data-lucide="mic"></i><span>Giữ để nói</span>
                    </button>
                    <button id="abortBtn" class="btn btn-outline btn-inline" type="button" title="Ngắt lời robot" disabled>
                        <i data-lucide="octagon-x"></i><span>Ngắt</span>
                    </button>
                </div>
            </div>
        </main>
    `;

    document.getElementById('backBtn').addEventListener('click', (event) => {
        navigateTo(event.currentTarget.getAttribute('data-path'));
    });
    refreshIcons();
    connectSocket(child.user_id);

    // Rời trang (router phát sonic:navigate) -> đóng WS + mic + audio, tránh phiên mồ côi.
    session.cleanupBound = () => cleanupSession();
    window.addEventListener('sonic:navigate', session.cleanupBound, { once: true });
}

// --------------------------------------------------------------------------
// Kết nối WS + xử lý event từ robot ảo
// --------------------------------------------------------------------------
function connectSocket(childId) {
    const token = localStorage.getItem('token') || '';
    const wsBase = API_ORIGIN.replace(/^http/i, 'ws');
    const url = `${wsBase}/api/parents/test-chat/ws?token=${encodeURIComponent(token)}&child_id=${encodeURIComponent(childId)}`;

    let socket;
    try {
        socket = new WebSocket(url);
    } catch {
        setStatus('circle-off', 'Không mở được kết nối — kiểm tra mạng rồi thử lại.');
        return;
    }
    session.socket = socket;

    socket.onmessage = (event) => {
        let msg;
        try {
            msg = JSON.parse(event.data);
        } catch {
            return;
        }
        handleServerEvent(msg);
    };
    socket.onclose = () => {
        if (session.socket === socket) {
            setStatus('circle-off', 'Phiên đã đóng. Quay lại rồi mở lại trang để nối lại.');
            setControlsEnabled(false);
            setRobotState('offline');
        }
    };
    socket.onerror = () => {
        setStatus('circle-off', 'Lỗi kết nối (backend chưa bật tính năng, hoặc mạng). Thử lại sau.');
        setRobotState('offline');
    };
}

function handleServerEvent(msg) {
    switch (msg.type) {
        case 'ready':
            setStatus('mic', 'Sẵn sàng! Gõ lời của bé hoặc giữ nút micro để nói.');
            setControlsEnabled(true);
            wireControlsOnce();
            setRobotState('idle');
            break;
        case 'speaking_start':
            setStatus('volume-2', 'Robot đang nói...');
            setRobotState('speaking');
            break;
        case 'sentence': {
            const text = stripEnTags(msg.text || '');
            if (text) appendBubble('robot', text);
            if (msg.wav_base64) enqueueAudio(msg.wav_base64);
            break;
        }
        case 'turn_end':
            setStatus('mic', 'Tới lượt bé — gõ hoặc giữ micro để nói.');
            setRobotState('idle');
            break;
        case 'error':
            appendBubble('system', msg.message || 'Có lỗi xảy ra.');
            showToast(msg.message || 'Có lỗi xảy ra', 'error');
            break;
        case 'closed':
            setStatus('circle-off', 'Backend đã đóng phiên (bé im lặng lâu hoặc robot chào tạm biệt).');
            setControlsEnabled(false);
            setRobotState('offline');
            break;
        default:
            console.debug('[TestChat] server_json', msg);
    }
}

// --------------------------------------------------------------------------
// Điều khiển: gửi text / giữ-để-nói / ngắt lời
// --------------------------------------------------------------------------
function wireControlsOnce() {
    const input = document.getElementById('chatInput');
    const sendBtn = document.getElementById('sendBtn');
    const talkBtn = document.getElementById('talkBtn');
    const abortBtn = document.getElementById('abortBtn');
    if (!input || input.dataset.wired) return;
    input.dataset.wired = '1';

    const sendText = () => {
        const text = input.value.trim();
        if (!text || !socketReady()) return;
        session.socket.send(JSON.stringify({ type: 'text', text }));
        appendBubble('user', text);
        input.value = '';
        setStatus('loader', 'Robot đang nghĩ...');
        setRobotState('thinking');
    };
    sendBtn.addEventListener('click', sendText);
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') sendText();
    });

    // Giữ-để-nói (push-to-talk): pointerdown ghi âm, thả ra thì gửi cả lượt nói.
    talkBtn.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        startRecording(talkBtn);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((name) => {
        talkBtn.addEventListener(name, () => stopRecording(talkBtn));
    });

    abortBtn.addEventListener('click', () => {
        if (socketReady()) session.socket.send(JSON.stringify({ type: 'abort' }));
        clearAudioQueue();
        setStatus('mic', 'Đã ngắt lời — bé nói tiếp nhé.');
    });
}

async function startRecording(talkBtn) {
    if (session.recorder || !socketReady()) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        showToast('Trình duyệt không hỗ trợ ghi âm — hãy dùng Chrome/Safari mới', 'error');
        return;
    }
    let stream;
    try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
        showToast('Không truy cập được micro — hãy cho phép quyền micro rồi thử lại', 'error');
        return;
    }
    // Chrome/Edge = webm/opus, Safari = mp4 (backend PyAV decode được cả hai).
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
        .find((type) => MediaRecorder.isTypeSupported(type)) || '';
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => sendRecordedAudio(chunks, recorder.mimeType || mimeType);
    recorder.start();
    session.recorder = recorder;
    session.stream = stream;
    talkBtn.classList.add('recording');
    talkBtn.querySelector('span').textContent = 'Thả để gửi';
    setStatus('mic', 'Đang nghe bé nói...');
    setRobotState('listening');
}

function stopRecording(talkBtn) {
    if (!session.recorder) return;
    try {
        session.recorder.stop();
    } catch { /* recorder đã dừng */ }
    session.recorder = null;
    if (session.stream) {
        session.stream.getTracks().forEach((track) => track.stop());
        session.stream = null;
    }
    talkBtn.classList.remove('recording');
    talkBtn.querySelector('span').textContent = 'Giữ để nói';
}

async function sendRecordedAudio(chunks, mimeType) {
    const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
    if (blob.size < 1000) {
        setStatus('mic', 'Lượt nói quá ngắn — giữ nút lâu hơn chút nhé.');
        setRobotState('idle');
        return;
    }
    if (!socketReady()) return;
    const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Không đọc được dữ liệu ghi âm'));
        reader.readAsDataURL(blob);
    }).catch(() => null);
    if (!dataUrl) {
        showToast('Không đọc được dữ liệu ghi âm', 'error');
        return;
    }
    session.socket.send(JSON.stringify({ type: 'audio', audio_base64: dataUrl }));
    appendBubble('user', '🎤 (lượt nói của bé)');
    setStatus('loader', 'Đang nhận dạng giọng nói...');
    setRobotState('thinking');
}

// --------------------------------------------------------------------------
// Phát audio robot theo hàng đợi (từng câu, đúng thứ tự)
// --------------------------------------------------------------------------
function enqueueAudio(wavBase64) {
    session.audioQueue.push(`data:audio/wav;base64,${wavBase64}`);
    if (!session.audioEl) playNextAudio();
}

function playNextAudio() {
    const next = session.audioQueue.shift();
    if (!next) {
        session.audioEl = null;
        return;
    }
    const audio = new Audio(next);
    session.audioEl = audio;
    audio.onended = playNextAudio;
    audio.onerror = playNextAudio;
    audio.play().catch(() => playNextAudio());
}

function clearAudioQueue() {
    session.audioQueue = [];
    if (session.audioEl) {
        try {
            session.audioEl.pause();
        } catch { /* bỏ qua */ }
        session.audioEl = null;
    }
}

// --------------------------------------------------------------------------
// Tiện ích UI nhỏ
// --------------------------------------------------------------------------
function socketReady() {
    return session.socket && session.socket.readyState === WebSocket.OPEN;
}

function setControlsEnabled(enabled) {
    ['chatInput', 'sendBtn', 'talkBtn', 'abortBtn'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.disabled = !enabled;
    });
}

function setStatus(icon, text) {
    const el = document.getElementById('chatStatus');
    if (!el) return;
    el.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(text)}</span>`;
    refreshIcons();
}

// Đổi biểu cảm "màn hình robot": chỉ đặt data-state, mọi biểu cảm/animation do CSS lo
// (connecting | idle | listening | thinking | speaking | offline). Xem styles.css .robot-screen.
function setRobotState(stateName) {
    const el = document.getElementById('robotScreen');
    if (el) el.dataset.state = stateName;
}

function appendBubble(kind, text) {
    const log = document.getElementById('chatLog');
    if (!log) return;
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${kind}`;
    bubble.textContent = text;
    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;
}

function stripEnTags(text) {
    return text.replace(/<\/?en>/g, '').replace(/\s+/g, ' ').trim();
}

function cleanupSession() {
    if (session.cleanupBound) {
        window.removeEventListener('sonic:navigate', session.cleanupBound);
        session.cleanupBound = null;
    }
    if (session.recorder) {
        try {
            session.recorder.stop();
        } catch { /* đã dừng */ }
        session.recorder = null;
    }
    if (session.stream) {
        session.stream.getTracks().forEach((track) => track.stop());
        session.stream = null;
    }
    clearAudioQueue();
    if (session.socket) {
        try {
            session.socket.close();
        } catch { /* đã đóng */ }
        session.socket = null;
    }
}
