import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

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
            <h1 className="text-xl font-bold">خطا در نمایش صفحه</h1>
            <p className="text-sm text-[#526583] leading-relaxed">
              به نظر می‌رسد داده‌های ذخیره‌شده مرورگر دچار تداخل شده‌اند. با زدن دکمه زیر می‌توانید
              صفحه را بدون از دست رفتن امکانات اصلی بازیابی کنید.
            </p>
            <button
              type="button"
              onClick={this.handleResetApp}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>بازنشانی و بارگذاری مجدد</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
