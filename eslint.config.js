import globals from 'globals';

// Cấu hình tối thiểu, cố ý KHÔNG bật rule phong cách (repo đã có phong cách riêng:
// 4 space, nháy đơn, chuỗi template HTML). Chỉ bắt lỗi thật: biến chưa khai báo,
// biến thừa, so sánh lỏng, và các bẫy hay gặp khi render bằng chuỗi.
export default [
    {
        files: ['js/**/*.js'],
        languageOptions: {
            ecmaVersion: 2023,
            sourceType: 'module',
            globals: {
                ...globals.browser,
                // Nạp qua thẻ <script> trong index.html (chưa bundle — xem Phase 6).
                lucide: 'readonly',
                Chart: 'readonly',
            },
        },
        rules: {
            'no-undef': 'error',
            'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            'no-console': 'off',
            eqeqeq: ['error', 'smart'],
            'no-var': 'error',
            'prefer-const': 'error',
        },
    },
    {
        files: ['js/**/*.test.js'],
        languageOptions: {
            globals: { ...globals.browser, ...globals.node },
        },
        rules: {
            'no-unused-vars': 'off',
        },
    },
];
