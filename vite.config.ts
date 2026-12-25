import { defineConfig } from 'vite';

// Bản rút gọn xóa hết chú thích giấy phép, nên gom giấy phép của thư viện vào một tệp đi kèm bản build
export default defineConfig({ build: { license: { fileName: 'licenses/npm.md' } } });
