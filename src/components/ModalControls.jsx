export function ModalCloseButton({ onClick, disabled = false }) {
  return (
    <button
      type="button"
      className="skwela-modal-close"
      aria-label="Close"
      onClick={onClick}
      disabled={disabled}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
  );
}
