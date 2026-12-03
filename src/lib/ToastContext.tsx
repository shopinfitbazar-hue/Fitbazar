"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, TriangleAlert, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  toasts: Toast[];
  addToast: (message: string, type?: ToastType) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType>({
  toasts: [],
  addToast: () => {},
  removeToast: () => {},
});

const toastStyles: Record<ToastType, string> = {
  success: "border-success/30",
  error: "border-fb-pink/30",
  info: "border-fb-orange/30",
};

const toastIconStyles: Record<ToastType, string> = {
  success: "bg-success text-white",
  error: "bg-fb-pink text-white",
  info: "bg-fb-orange text-white",
};

const toastIcons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: TriangleAlert,
};

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: ToastType = "info") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 3000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[1200] flex flex-col items-center gap-3 px-4 md:bottom-6">
        {toasts.map((toast) => {
          const Icon = toastIcons[toast.type];

          return (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex min-h-14 w-full max-w-[440px] items-center gap-3 rounded-[8px] border bg-card/95 px-3 py-3 text-left shadow-[0_18px_48px_rgba(16,24,39,0.18)] backdrop-blur-xl ${toastStyles[toast.type]}`}
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${toastIconStyles[toast.type]}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="flex-1 text-[14px] font-medium text-text-primary">{toast.message}</span>
              <button type="button" onClick={() => removeToast(toast.id)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-muted transition-colors hover:bg-black/5 hover:text-text-primary" aria-label="Dismiss message">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
