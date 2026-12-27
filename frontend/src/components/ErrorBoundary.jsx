import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { getStoredUser } from '../api/client';
import { targetPath } from '../config/appTarget';
import { getDefaultRouteByRole } from '../context/AuthContext';

function resolveHomeHref() {
  try {
    const user = getStoredUser();
    if (user?.VaiTro) {
      return getDefaultRouteByRole(user.VaiTro);
    }
  } catch {
    // ignore storage read failure
  }
  return targetPath('/');
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const homeHref = resolveHomeHref();

    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center p-4">
        <div
          role="alert"
          className="evo-card w-full max-w-md p-6 text-center space-y-4"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-danger-ink">
            <AlertTriangle aria-hidden="true" className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold text-ink">
              Đã xảy ra sự cố giao diện
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Trang gặp sự cố hiển thị tạm thời. Bạn có thể tải lại trang hoặc quay về trang chính để tiếp tục làm việc.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="evo-btn-primary"
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              Tải lại trang
            </button>
            <a
              href={homeHref}
              onClick={() => this.setState({ hasError: false })}
              className="evo-btn-secondary"
            >
              <Home aria-hidden="true" className="h-4 w-4" />
              Về trang chủ
            </a>
          </div>
        </div>
      </div>
    );
  }
}
