import { EMULATED, GOOGLE, LOCAL } from './link';

/** Đăng nhập Google để giữ Sổ Tu Sĩ. Chỉ xin một vé chứng minh tài khoản rồi thoát ngay; tài khoản ẩn danh dùng khi gặp người khác không đổi. */
export type SignIn = () => Promise<string>;
/** Hỏi trước dự án đã bật đăng nhập Google và cho phép trang này chưa. Chưa thì trả null để ẩn nút. */
async function opened(): Promise<boolean> {
  if (EMULATED) return true;
  if (!GOOGLE) return false;
  const api = 'https://identitytoolkit.googleapis.com/v1/', key = `?key=${GOOGLE.apiKey}`;
  try {
    // Hỏi tên miền trước: chưa cho phép trang này thì khỏi hỏi tiếp, đỡ một dòng lỗi đỏ trong console
    const p = await fetch(`${api}projects${key}`);
    if (!p.ok || !((await p.json()) as { authorizedDomains?: string[] }).authorizedDomains?.includes(location.hostname)) return false;
    // Địa chỉ phải thuộc đúng dự án đăng nhập: trang web nằm ở dự án Hosting khác nên Google từ chối nếu gửi địa chỉ trang
    return (await fetch(`${api}accounts:createAuthUri${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ providerId: 'google.com', continueUri: `https://${GOOGLE.authDomain}/__/auth/handler` }) })).ok;
  } catch { return false; }
}
/** Tải sẵn thư viện lúc mở bảng: cửa sổ đăng nhập phải bật ngay trong cú bấm, chờ tải thì trình duyệt chặn. */
export async function prepareGoogle(): Promise<SignIn | null> {
  if (!(await opened())) return null;
  const [{ initializeApp, getApps }, au] = await Promise.all([import('firebase/app'), import('firebase/auth')]), had = getApps().find((q) => q.name === 'google');
  const app = had ?? initializeApp(EMULATED ? { ...LOCAL, authDomain: 'demo-kiem-hiep.firebaseapp.com' } : { ...GOOGLE }, 'google');
  const auth = had ? au.getAuth(app) : au.initializeAuth(app, { persistence: au.inMemoryPersistence, popupRedirectResolver: au.browserPopupRedirectResolver });
  if (!had && EMULATED) au.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const provider = new au.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return async () => { try { return await (await au.signInWithPopup(auth, provider)).user.getIdToken(); } finally { void au.signOut(auth).catch(() => {}); } };
}
/** Câu báo lỗi cho người chơi. Rỗng nghĩa là họ tự đóng cửa sổ. */
export function googleWhy(e: unknown): string {
  const c = (e as { code?: string } | null)?.code ?? '';
  return c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request' ? '' : c === 'auth/popup-blocked' ? 'Trình duyệt chặn cửa sổ đăng nhập. Cho phép cửa sổ bật lên rồi thử lại.' : 'Chưa đăng nhập được Google. Nếu đang mở trong ứng dụng khác, hãy mở bằng Chrome hoặc Safari.';
}
