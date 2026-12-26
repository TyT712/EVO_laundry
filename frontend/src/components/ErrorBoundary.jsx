import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Lỗi hiển thị giao diện không mong muốn.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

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
            <p className="text-sm text-slate-600">
              {this.state.errorMessage}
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
              href="/"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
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
