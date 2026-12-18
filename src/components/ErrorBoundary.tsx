import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { isModuleVersionMismatchError, triggerGuardedPageReload } from '../utils/lazyWithRetry';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isModuleMismatch: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, isModuleMismatch: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      isModuleMismatch: isModuleVersionMismatchError(error),
    };
  }

  componentDidCatch(error: Error) {
    if (isModuleVersionMismatchError(error)) {
      triggerGuardedPageReload();
    }
  }

  handleReloadOnly = () => {
    window.location.reload();
  };

  handleResetApp = () => {
    try {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('sham_')) {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FAF5EC] text-[#142542] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#C99E67]/35 shadow-xl p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0A1830] text-[#E2C391] flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold">
              {this.state.isModuleMismatch ? 'به‌روزرسانی نسخه صفحه' : 'خطا در نمایش صفحه'}
            </h1>
            <p className="text-sm text-[#526583] leading-relaxed">
              {this.state.isModuleMismatch
                ? 'نسخه جدیدی از بخش‌های فروشگاه منتشر شده و مرورگر هنوز نسخه قبلی را در حافظه نگه داشته است. با بارگذاری مجدد، صفحه بلافاصله همگام‌سازی می‌شود.'
                : 'در رندر این بخش خطایی رخ داد. ابتدا صفحه را مجدداً بارگذاری کنید و در صورت تداوم، داده‌های موقت مرورگر را بازنشانی نمایید.'}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReloadOnly}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>بارگذاری مجدد صفحه</span>
              </button>
              {!this.state.isModuleMismatch && (
                <button
                  type="button"
                  onClick={this.handleResetApp}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#C99E67]/40 text-[#142542] text-xs font-semibold hover:bg-[#FAF5EC] cursor-pointer"
                >
                  <span>پاک‌سازی کش محلی</span>
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
