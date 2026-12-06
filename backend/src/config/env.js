import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

export function getJwtSecret() {
  const secret = String(process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      'Cấu hình bảo mật thiếu JWT_SECRET hợp lệ (tối thiểu 16 ký tự). Vui lòng thiết lập biến môi trường JWT_SECRET trước khi khởi động máy chủ.'
    );
  }
  return secret;
}

export function getJwtExpiresIn() {
  return String(process.env.JWT_EXPIRES_IN || '12h').trim() || '12h';
}

export function getCorsOrigins() {
  const raw = String(process.env.CORS_ORIGINS || '').trim();
  if (!raw) return DEFAULT_CORS_ORIGINS;
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
