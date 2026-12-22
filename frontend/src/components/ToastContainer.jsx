import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon =
          toast.type === "error"
            ? AlertCircle
            : toast.type === "success"
              ? CheckCircle2
              : Info;
        const iconColor =
          toast.type === "error"
            ? "var(--rose)"
            : toast.type === "success"
              ? "var(--emerald)"
              : "var(--sky)";

        return (
          <div key={toast.id} className={`toast ${toast.type || "info"}`}>
            <Icon size={16} style={{ color: iconColor, flexShrink: 0, marginTop: 1 }} />
            <span style={{ lineHeight: 1.4 }}>{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
