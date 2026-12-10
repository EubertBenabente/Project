import "../styles/loadingPage.css";
import owlLogo from "../assets/owl-logo.webp";

export default function LoadingPage({ exiting = false }) {
  return (
    <main
      className={`loading-page${exiting ? " is-exiting" : ""}`}
      role="status"
      aria-label="Loading Eskwela Ta"
      aria-hidden={exiting}
    >
      <div className="loading-page-brand">
        <div className="loading-page-logo-wrap">
          <span className="loading-page-splash" aria-hidden="true" />
          <img className="loading-page-logo" src={owlLogo} alt="Eskwela Ta owl" />
        </div>
        <h1 className="loading-page-title">Eskwela Ta</h1>
        <div className="loading-page-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </main>
  );
}
