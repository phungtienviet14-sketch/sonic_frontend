import { defineConfig } from 'vitest/config';

// Lưới an toàn cho app ba mẹ. App render bằng chuỗi HTML + DOM thật, nên test chạy
// trong jsdom; phần logic thuần (nhãn, dựng payload, đọc lỗi API) tách ra hàm export
// được để test không phải dựng cả màn.
export default defineConfig({
    test: {
        environment: 'jsdom',
        include: ['js/**/*.test.js'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html'],
            // Chỉ đo mã nguồn thật, không đo chính file test.
            include: ['js/**/*.js'],
            exclude: ['js/**/*.test.js'],
        },
    },
});
