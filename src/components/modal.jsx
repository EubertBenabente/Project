import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "../styles/feedback-modal.css";
import { FeedbackContext, useFeedback } from "./feedback-context.js";

const TYPE_CONTENT = {
  success: { title: "All done", icon: "✓", label: "Success" },
  error: { title: "Something went wrong", icon: "!", label: "Error" },
  warning: { title: "Please check", icon: "!", label: "Warning" },
  info: { title: "Good to know", icon: "i", label: "Information" },
  loading: { title: "Working on it", icon: "", label: "Loading" },
  confirm: { title: "Are you sure?", icon: "?", label: "Confirmation" },
};

export function FeedbackProvider({ children }) {
  const [modal, setModal] = useState(null);
  const timerRef = useRef(null);
  const confirmationRef = useRef(null);
  const confirmButtonRef = useRef(null);
  const modalType = modal?.type;
  const modalDismissible = modal?.dismissible;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const close = useCallback(() => {
    clearTimer();
    if (confirmationRef.current) {
      confirmationRef.current(false);
      confirmationRef.current = null;
    }
    setModal(null);
  }, [clearTimer]);

  const show = useCallback((options) => {
    clearTimer();
    if (confirmationRef.current) {
      confirmationRef.current(false);
      confirmationRef.current = null;
    }

    const type = options.type || "info";
    setModal({
      type,
      title: options.title || TYPE_CONTENT[type]?.title || "Notice",
      message: options.message || "",
      progress: Number.isFinite(options.progress)
        ? Math.max(0, Math.min(100, Math.round(options.progress)))
        : null,
      confirmLabel: options.confirmLabel || "Continue",
      cancelLabel: options.cancelLabel || "Cancel",
      danger: Boolean(options.danger),
      dismissible: options.dismissible !== false && type !== "loading",
    });

    const duration = options.duration ??
      (type === "success" || type === "info" ? 2800 : 0);
    if (duration > 0) {
      timerRef.current = window.setTimeout(() => {
        setModal(null);
        timerRef.current = null;
      }, duration);
    }
  }, [clearTimer]);

  const success = useCallback((message, options = {}) => {
    show({ ...options, type: "success", message });
  }, [show]);

  const error = useCallback((message, options = {}) => {
    show({ ...options, type: "error", message, duration: 0 });
  }, [show]);

  const warning = useCallback((message, options = {}) => {
    show({ ...options, type: "warning", message, duration: 0 });
  }, [show]);

  const info = useCallback((message, options = {}) => {
    show({ ...options, type: "info", message });
  }, [show]);

  const loading = useCallback((message, options = {}) => {
    show({ ...options, type: "loading", message, duration: 0 });
  }, [show]);

  const updateLoading = useCallback((message, progress) => {
    setModal((current) => {
      if (!current || current.type !== "loading") return current;

      return {
        ...current,
        message: message ?? current.message,
        progress: Number.isFinite(progress)
          ? Math.max(0, Math.min(100, Math.round(progress)))
          : current.progress,
      };
    });
  }, []);

  const confirm = useCallback((options) => {
    clearTimer();
    if (confirmationRef.current) {
      confirmationRef.current(false);
      confirmationRef.current = null;
    }
    setModal({
      type: "confirm",
      title: options.title || TYPE_CONTENT.confirm.title,
      message: options.message || "",
      confirmLabel: options.confirmLabel || "Confirm",
      cancelLabel: options.cancelLabel || "Cancel",
      danger: Boolean(options.danger),
      dismissible: true,
    });
    return new Promise((resolve) => {
      confirmationRef.current = resolve;
    });
  }, [clearTimer]);

  const resolveConfirmation = useCallback((confirmed) => {
    const resolve = confirmationRef.current;
    confirmationRef.current = null;
    setModal(null);
    if (resolve) resolve(confirmed);
  }, []);

  useEffect(() => {
    if (!modalType) return undefined;
    const previousFocus = document.activeElement;
    confirmButtonRef.current?.focus();
    document.body.classList.add("feedback-modal-open");

    function handleKeyDown(event) {
      if (event.key === "Escape" && modalDismissible) {
        if (modalType === "confirm") resolveConfirmation(false);
        else close();
      }

      if (event.key === "Tab") {
        const dialog = document.querySelector(".feedback-modal");
        const focusable = dialog?.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("feedback-modal-open");
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [modalType, modalDismissible, close, resolveConfirmation]);

  useEffect(() => () => {
    clearTimer();
    if (confirmationRef.current) confirmationRef.current(false);
  }, [clearTimer]);

  const value = useMemo(
    () => ({ show, success, error, warning, info, loading, updateLoading, confirm, close }),
    [show, success, error, warning, info, loading, updateLoading, confirm, close]
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {modal && (
        <div
          className="feedback-modal-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              modal.dismissible
            ) {
              if (modal.type === "confirm") resolveConfirmation(false);
              else close();
            }
          }}
        >
          <section
            className={`feedback-modal feedback-modal--${modal.type}${modal.danger ? " feedback-modal--danger" : ""}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="feedback-modal-title"
            aria-describedby="feedback-modal-message"
          >
            <div className="feedback-modal-indicator" aria-hidden="true">
              {modal.type === "loading"
                ? <span className="feedback-modal-spinner" />
                : TYPE_CONTENT[modal.type]?.icon}
            </div>
            <div className="feedback-modal-content">
              <span className="feedback-modal-label">
                {TYPE_CONTENT[modal.type]?.label}
              </span>
              <h2 id="feedback-modal-title">{modal.title}</h2>
              <p id="feedback-modal-message">{modal.message}</p>
              {modal.type === "loading" && modal.progress !== null && (
                <div
                  className="feedback-modal-progress"
                  role="progressbar"
                  aria-label="Schedule upload progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={modal.progress}
                >
                  <div className="feedback-modal-progress-heading">
                    <span>Progress</span>
                    <span>{modal.progress}%</span>
                  </div>
                  <div className="feedback-modal-progress-track">
                    <span style={{ width: `${modal.progress}%` }} />
                  </div>
                </div>
              )}
            </div>
            <div className="feedback-modal-actions">
              {modal.type === "confirm" ? (
                <>
                  <button
                    type="button"
                    className="feedback-modal-button feedback-modal-button--secondary"
                    onClick={() => resolveConfirmation(false)}
                  >
                    {modal.cancelLabel}
                  </button>
                  <button
                    ref={confirmButtonRef}
                    type="button"
                    className={`feedback-modal-button${modal.danger ? " feedback-modal-button--danger" : ""}`}
                    onClick={() => resolveConfirmation(true)}
                  >
                    {modal.confirmLabel}
                  </button>
                </>
              ) : modal.type !== "loading" ? (
                <button
                  ref={confirmButtonRef}
                  type="button"
                  className="feedback-modal-button"
                  onClick={close}
                >
                  {modal.confirmLabel}
                </button>
              ) : null}
            </div>
          </section>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export default function Modal(props) {
  const { show } = useFeedback();
  useEffect(() => {
    if (props?.type) show(props);
  }, [props, show]);
  return null;
}