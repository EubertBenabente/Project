
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  generateAIStudyQuiz,
  generateAIReviewer,
  getStudyFiles,
  uploadStudyFile,
  downloadStudyFile,
  deleteStudyFile,
  getStudyReviewers,
  saveStudyReviewer,
  downloadStudyReviewerPdf,
  deleteStudyReviewer,
} from "../services/api.js";
import { readStudyText } from "../utils/readStudyText.js";
import "../styles/std.css";
import { useFeedback } from "../components/feedback-context.js";
import { ModalCloseButton } from "../components/ModalControls.jsx";
import "../styles/modal-system.css";

function StudyLibrarySkeleton() {
  return (
    <div
      className="study-library study-library-skeleton skwela-skeleton"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading your study library"
    >
      <style>{`
        .study-library-skeleton {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 24px;
        }

        .study-skeleton-section {
          min-width: 0;
        }

        .study-skeleton-heading {
          width: 150px;
          height: 22px;
          margin: 0 0 18px;
          border-radius: 7px;
        }

        .study-skeleton-row {
          display: flex;
          align-items: center;
          gap: 14px;
          min-height: 66px;
          margin-bottom: 12px;
          padding: 12px;
          border: 1px solid var(--skwela-skeleton-border);
          border-radius: 14px;
          background: var(--skwela-skeleton-surface);
        }

        .study-skeleton-line {
          width: min(70%, 240px);
          height: 12px;
        }

        .study-skeleton-line.short {
          width: 42%;
          margin-top: 8px;
          opacity: 0.7;
        }

        .study-skeleton-icon {
          flex: 0 0 40px;
          width: 40px;
          height: 40px;
        }

        .study-skeleton-menu {
          width: 18px;
          height: 18px;
          margin-left: auto;
        }

        @media (max-width: 680px) {
          .study-library-skeleton {
            grid-template-columns: minmax(0, 1fr);
            gap: 20px;
          }
        }

      `}</style>

      {["Uploaded Files", "Generated Files"].map((section) => (
        <section className="study-library-section study-skeleton-section" key={section}>
          <div className="study-skeleton-heading" aria-hidden="true" />
          {[0, 1, 2].map((item) => (
            <div className="study-skeleton-row" key={item} aria-hidden="true">
              <span className="study-skeleton-icon" />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="study-skeleton-line" />
                <span className="study-skeleton-line short" />
              </span>
              <span className="study-skeleton-menu" />
            </div>
          ))}
        </section>
      ))}

      <span className="study-skeleton-sr-only">Loading saved study files...</span>
      <style>{`.study-skeleton-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }`}</style>
    </div>
  );
}

export default function Study() {
  const feedback = useFeedback();
  const navigate = useNavigate();

  const isGuest =
    localStorage.getItem("skwela_guest_session") === "true" &&
    !localStorage.getItem("skwela_token");

  const fileInput = useRef(null);
  const quizFileInput = useRef(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [reviewerOpen, setReviewerOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);

  const [files, setFiles] = useState([]);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [generatedFiles, setGeneratedFiles] = useState([]);

  const [libraryLoading, setLibraryLoading] = useState(!isGuest);
  const libraryMountedRef = useRef(false);
  const libraryLoadStartedRef = useRef(false);
  const [storageError, setStorageError] = useState("");
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [downloadingReviewerId, setDownloadingReviewerId] = useState(null);

  const [activeFile, setActiveFile] = useState(null);
  const [generateProgress, setGenerateProgress] = useState(0);

  const [reviewerGenerating, setReviewerGenerating] = useState(false);
  const [reviewerError, setReviewerError] = useState("");
  const [activeReviewer, setActiveReviewer] = useState(null);

  const [questionFormat, setQuestionFormat] = useState("MCQ");
  const [questionCount, setQuestionCount] = useState("10");
  const [difficulty, setDifficulty] = useState("Moderate");

  const [quizSourceFile, setQuizSourceFile] = useState(null);
  const [quizUploadProgress, setQuizUploadProgress] = useState(0);
  const [quizGenerating, setQuizGenerating] = useState(false);
  const [quizError, setQuizError] = useState("");

  const [generatedQuiz, setGeneratedQuiz] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // LOAD FILES AND REVIEWERS FROM SKWELADB
  useEffect(() => {
    libraryMountedRef.current = true;

    if (libraryLoadStartedRef.current) {
      return () => {
        libraryMountedRef.current = false;
      };
    }

    libraryLoadStartedRef.current = true;

    async function loadStudyLibrary() {
      if (isGuest) {
        setLibraryLoading(false);
        return;
      }

      try {
        const [backendFiles, backendReviewers] = await Promise.all([
          getStudyFiles(),
          getStudyReviewers(),
        ]);

        if (!libraryMountedRef.current) return;

        const safeFiles = Array.isArray(backendFiles)
          ? backendFiles
          : [];

        const safeReviewers = Array.isArray(backendReviewers)
          ? backendReviewers
          : [];

        setUploadedFiles(safeFiles);

        const formattedReviewers = safeReviewers.map((reviewer) => {
          const sourceFile = safeFiles.find(
            (file) => file.id === reviewer.studyFileId
          );

          const sourceName = sourceFile?.fileName || "Unknown source";

          return {
            id: reviewer.id,
            sourceFileId: reviewer.studyFileId,
            sourceName,
            name:
              reviewer.pdfFileName ||
              `${reviewer.title || "Study Reviewer"}.pdf`,
            title: reviewer.title,
            sections: reviewer.sections,
            createdAt: reviewer.createdAt,
          };
        });

        setGeneratedFiles(formattedReviewers);
        setStorageError("");
      } catch (error) {
        if (!libraryMountedRef.current) return;

        console.error("Could not load study library.", error);

        setStorageError(
          error.message ||
            "Study files could not be loaded. Please check your connection."
        );

        feedback.error(
          error.message ||
            "Study files could not be loaded. Please check your connection."
        );
      } finally {
        if (libraryMountedRef.current) {
          setLibraryLoading(false);
        }
      }
    }

    loadStudyLibrary();

    return () => {
      libraryMountedRef.current = false;
    };
  }, [feedback, isGuest]);

  // SIMULATED PREPARATION PROGRESS FOR SELECTED FILES
  useEffect(() => {
    if (!files.some((item) => item.progress < 100)) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setFiles((currentFiles) =>
        currentFiles.map((item) => ({
          ...item,
          progress: Math.min(100, item.progress + 10),
        }))
      );
    }, 100);

    return () => window.clearInterval(timer);
  }, [files]);

  // QUIZ FILE PREPARATION PROGRESS
  useEffect(() => {
    if (!quizSourceFile || quizUploadProgress >= 100) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setQuizUploadProgress((progress) =>
        Math.min(100, progress + 10)
      );
    }, 80);

    return () => window.clearTimeout(timer);
  }, [quizSourceFile, quizUploadProgress]);

  function openFilePicker() {
    if (isGuest) return;
    fileInput.current?.click();
  }

  function openQuizFilePicker() {
    if (isGuest) return;
    quizFileInput.current?.click();
  }

  // SELECT QUIZ SOURCE FILE
  function handleQuizFileChange(event) {
    if (isGuest) return;

    const [file] = Array.from(event.target.files || []);

    event.target.value = "";

    if (!file) return;

    setQuizSourceFile(null);
    setQuizUploadProgress(0);
    setQuizError("");

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["pdf", "docx", "txt"].includes(extension)) {
      setQuizError(
        "Choose a PDF, DOCX, or TXT file. Legacy DOC files are not supported."
      );

      feedback.warning(
        "Choose a PDF, DOCX, or TXT file. Legacy DOC files are not supported."
      );

      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setQuizError("Choose a file smaller than 25 MB.");
      feedback.warning("Choose a file smaller than 25 MB.");
      return;
    }

    setQuizSourceFile(file);
    setQuizUploadProgress(0);
  }

  // GENERATE AI QUIZ
  async function handleGenerateQuiz() {
    if (isGuest) return;

    if (!quizSourceFile) {
      setQuizError("Upload a source file before generating the quiz.");
      return;
    }

    setQuizGenerating(true);
    setQuizError("");
    feedback.loading("Generating your practice quiz…");

    try {
      const sourceText = await readStudyText(quizSourceFile);

      const response = await generateAIStudyQuiz({
        sourceText,
        format: questionFormat,
        count: Number(questionCount),
        difficulty,
      });

      const questions = response?.data?.questions;

      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error(
          "The AI provider returned an invalid quiz. Please try again."
        );
      }

      const validQuestions = questions.map((question, index) => {
        if (
          !question.prompt ||
          !Array.isArray(question.options) ||
          !question.answer ||
          !question.options.includes(question.answer)
        ) {
          throw new Error(
            `Question ${index + 1} has an invalid format. Please generate the quiz again.`
          );
        }

        return {
          type: question.type || "MCQ",
          prompt: question.prompt,
          options: question.options,
          answer: question.answer,
          explanation:
            question.explanation || "No explanation provided.",
        };
      });

      setGeneratedQuiz({
        sourceName: quizSourceFile.name,
        format: questionFormat,
        difficulty,
        questions: validQuestions,
      });

      setQuizAnswers({});
      setQuizSubmitted(false);

      feedback.success("Your practice quiz is ready.");
    } catch (error) {
      console.error("Could not generate the AI practice quiz.", error);

      setQuizError(
        error instanceof Error
          ? error.message
          : "Could not generate the AI practice quiz."
      );

      feedback.error(
        error instanceof Error
          ? error.message
          : "Could not generate the AI practice quiz."
      );
    } finally {
      setQuizGenerating(false);
    }
  }

  function submitQuizAnswers() {
    setQuizSubmitted(true);
    feedback.success("Your quiz has been submitted.");
  }

  // RESET QUIZ CONFIGURATION
  function resetQuizConfiguration() {
    setGeneratedQuiz(null);
    setQuizSourceFile(null);
    setQuizUploadProgress(0);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizError("");
  }

  // REVIEWER FILE SELECTION
  function handleFileChange(event) {
    if (isGuest) return;

    const newFiles = Array.from(event.target.files || []);

    event.target.value = "";

    const supportedFiles = newFiles.filter((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();

      return (
        ["pdf", "docx", "txt"].includes(extension) &&
        file.size <= 20 * 1024 * 1024
      );
    });

    if (supportedFiles.length !== newFiles.length) {
      feedback.warning(
        "Only PDF, DOCX, and TXT files up to 20 MB are supported."
      );
    }

    setFiles((currentFiles) => {
      const uniqueFiles = supportedFiles.filter(
        (file) =>
          !currentFiles.some(
            (item) =>
              item.file.name === file.name &&
              item.file.size === file.size &&
              item.file.lastModified === file.lastModified
          )
      );

      return [
        ...currentFiles,
        ...uniqueFiles.map((file) => ({
          file,
          progress: 0,
        })),
      ];
    });
  }

  function removeFile(fileToRemove) {
    setFiles((currentFiles) =>
      currentFiles.filter((item) => item.file !== fileToRemove)
    );
  }

  // UPLOAD SELECTED FILES TO ASP.NET BACKEND
  async function addUploadedFiles() {
    if (isGuest || uploadingFiles || files.length === 0) return;

    setUploadingFiles(true);
    setStorageError("");
    feedback.loading("Uploading your study files…");

    const uploadedSuccessfully = [];

    try {
      for (const item of files) {
        try {
          const result = await uploadStudyFile(item.file);
          uploadedSuccessfully.push(result);
        } catch (error) {
          console.error(
            `Could not upload ${item.file.name}.`,
            error
          );

          throw new Error(`${item.file.name}: ${error.message}`);
        }
      }

      const latestFiles = await getStudyFiles();

      setUploadedFiles(
        Array.isArray(latestFiles) ? latestFiles : []
      );

      setFiles([]);
      setReviewerOpen(false);

      feedback.success("Your study files have been uploaded.");
    } catch (error) {
      setStorageError(`Upload failed. ${error.message}`);
      feedback.error(`Upload failed. ${error.message}`);

      if (uploadedSuccessfully.length > 0) {
        try {
          const latestFiles = await getStudyFiles();

          setUploadedFiles(
            Array.isArray(latestFiles) ? latestFiles : []
          );
        } catch (refreshError) {
          console.error(
            "Could not refresh uploaded files.",
            refreshError
          );
        }
      }
    } finally {
      setUploadingFiles(false);
    }
  }

  // OPEN REVIEWER GENERATION
  function openGeneration(file) {
    if (isGuest) return;

    setActiveFile(file);
    setActiveReviewer(null);
    setGenerateProgress(0);
    setReviewerError("");
    setReviewerGenerating(false);
    setGenerateOpen(true);
  }

  // GENERATE AND SAVE REVIEWER TO SKWELADB
  async function handleGenerateReviewer() {
    if (isGuest) return;

    if (!activeFile) {
      setReviewerError("Please select a source file.");
      return;
    }

    setReviewerGenerating(true);
    setReviewerError("");
    setGenerateProgress(10);

    feedback.loading("Creating your study reviewer…");

    try {
      const blob = await downloadStudyFile(activeFile.id);

      setGenerateProgress(25);

      const sourceFile = new File(
        [blob],
        activeFile.fileName,
        {
          type: activeFile.contentType || blob.type,
        }
      );

      const sourceText = await readStudyText(sourceFile);

      if (!sourceText || !sourceText.trim()) {
        throw new Error(
          "No readable text was found in this document."
        );
      }

      setGenerateProgress(45);

      const response = await generateAIReviewer(sourceText);
      const reviewer = response?.data;

      if (
        !reviewer ||
        !reviewer.title ||
        !Array.isArray(reviewer.sections) ||
        reviewer.sections.length === 0
      ) {
        throw new Error(
          "The AI provider returned an invalid reviewer. Please try again."
        );
      }

      const validSections = reviewer.sections.map((section, index) => {
        if (
          typeof section.heading !== "string" ||
          typeof section.content !== "string" ||
          !section.heading.trim() ||
          !section.content.trim()
        ) {
          throw new Error(
            `Reviewer section ${index + 1} has invalid content.`
          );
        }

        return {
          heading: section.heading,
          content: section.content,
        };
      });

      setGenerateProgress(75);

      // SAVE REVIEWER AND GENERATE PDF ON BACKEND
      const savedReviewer = await saveStudyReviewer({
        title: reviewer.title,
        studyFileId: activeFile.id,
        sections: validSections,
      });

      const generatedReviewer = {
        id: savedReviewer.id,
        sourceFileId: savedReviewer.studyFileId,
        sourceName: activeFile.fileName,
        name:
          savedReviewer.pdfFileName ||
          `${savedReviewer.title}.pdf`,
        title: savedReviewer.title,
        sections: savedReviewer.sections,
        createdAt: savedReviewer.createdAt,
      };

      setGeneratedFiles((currentFiles) => [
        generatedReviewer,
        ...currentFiles,
      ]);

      setActiveReviewer(generatedReviewer);
      setGenerateProgress(100);
      setStorageError("");

      feedback.success("Your study reviewer PDF has been created.");
    } catch (error) {
      console.error("Could not generate or save reviewer.", error);

      setReviewerError(
        error instanceof Error
          ? error.message
          : "Could not generate or save the reviewer."
      );

      feedback.error(
        error instanceof Error
          ? error.message
          : "Could not generate or save the reviewer."
      );
    } finally {
      setReviewerGenerating(false);
    }
  }

  // DOWNLOAD ACTUAL GENERATED PDF FROM BACKEND
  async function downloadReviewer(file) {
    if (isGuest || downloadingReviewerId !== null) return;

    setDownloadingReviewerId(file.id);

    try {
      const blob = await downloadStudyReviewerPdf(file.id);

      const pdfBlob = new Blob([blob], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(pdfBlob);

      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = file.name || "Study Reviewer.pdf";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);

      feedback.success("Your reviewer PDF has been downloaded.");
    } catch (error) {
      console.error("Could not download reviewer PDF.", error);

      feedback.error(
        error.message || "Could not download the reviewer PDF."
      );
    } finally {
      setDownloadingReviewerId(null);
    }
  }

  // DELETE UPLOADED FILE FROM BACKEND
  async function removeUploadedFile(fileToRemove) {
    if (isGuest || deletingFileId !== null) return;

    const confirmed = await feedback.confirm({
      title: "Delete uploaded file?",
      message: `"${fileToRemove.fileName}" will be permanently removed.`,
      confirmLabel: "Delete file",
      danger: true,
    });

    if (!confirmed) return;

    setDeletingFileId(fileToRemove.id);
    setStorageError("");

    feedback.loading("Deleting the uploaded file…");

    try {
      await deleteStudyFile(fileToRemove.id);

      setUploadedFiles((currentFiles) =>
        currentFiles.filter(
          (file) => file.id !== fileToRemove.id
        )
      );

      if (activeFile?.id === fileToRemove.id) {
        setActiveFile(null);
        setGenerateOpen(false);
      }

      feedback.success("The uploaded file has been deleted.");
    } catch (error) {
      console.error("Could not delete study file.", error);

      setStorageError(
        error.message || "Could not delete the study file."
      );

      feedback.error(
        error.message || "Could not delete the study file."
      );
    } finally {
      setDeletingFileId(null);
    }
  }

  // DELETE GENERATED REVIEWER AND ITS PHYSICAL PDF
  async function removeGeneratedFile(fileToRemove) {
    if (isGuest) return;

    const confirmed = await feedback.confirm({
      title: "Delete generated reviewer?",
      message: `"${fileToRemove.name}" will be permanently removed.`,
      confirmLabel: "Delete reviewer",
      danger: true,
    });

    if (!confirmed) return;

    try {
      setStorageError("");
      feedback.loading("Deleting the reviewer…");

      await deleteStudyReviewer(fileToRemove.id);

      setGeneratedFiles((currentFiles) =>
        currentFiles.filter(
          (file) => file.id !== fileToRemove.id
        )
      );

      if (activeReviewer?.id === fileToRemove.id) {
        setActiveReviewer(null);
      }

      feedback.success("The generated reviewer has been deleted.");
    } catch (error) {
      console.error("Could not delete generated reviewer.", error);

      setStorageError(
        error.message || "Could not delete the generated reviewer."
      );

      feedback.error(
        error.message || "Could not delete the generated reviewer."
      );
    }
  }

  // CALCULATE QUIZ SCORE
  const quizScore = generatedQuiz
    ? generatedQuiz.questions.reduce(
        (score, question, index) =>
          score +
          (quizAnswers[index] === question.answer ? 1 : 0),
        0
      )
    : 0;

  // GUEST ACCESS RESTRICTION
  if (isGuest) {
    return (
      <main className="study-page study-page--guest">
        <section
          className="study-guest-card"
          aria-labelledby="study-guest-title"
          aria-describedby="study-guest-description"
        >
          <div className="study-guest-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M4 5.5c2.8-.9 5.6-.5 8 1.2v13c-2.4-1.7-5.2-2.1-8-1.2v-13Z" />
              <path d="M20 5.5c-2.8-.9-5.6-.5-8 1.2v13c2.4-1.7 5.2-2.1 8-1.2v-13Z" />
            </svg>
          </div>

          <span className="study-guest-label">Registered account</span>
          <h2 id="study-guest-title">Study Tools Require an Account</h2>

          <p id="study-guest-description">
            Register or sign in to access document uploads,
            AI-generated reviewers, and practice quizzes.
          </p>

          <button
            type="button"
            className="study-guest-action"
            onClick={() =>
              navigate("/login", {
                state: { authEntry: true },
              })
            }
          >
            Register or Sign In
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="study-page">

      {storageError && (
        <p className="study-storage-error" role="alert">
          {storageError}
        </p>
      )}

      {libraryLoading ? (
        <StudyLibrarySkeleton />
      ) : uploadedFiles.length === 0 &&
        generatedFiles.length === 0 ? (

        <section
          className="study-uploader"
          aria-labelledby="study-upload-title"
        >
          <svg
            className="study-cloud-icon"
            viewBox="0 0 96 76"
            role="img"
            aria-label="Upload"
          >
            <path
              d="M25 62a18 18 0 0 1-2-36 27 27 0 0 1 50-6 21 21 0 0 1 1 42H25Z"
              fill="currentColor"
            />

            <path
              d="M48 70V34m0 0L37 45m11-11 11 11"
              fill="none"
              stroke="#fff"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <h2 id="study-upload-title">
            Upload a document
          </h2>

          <p>pdf to ready note/mock question</p>

          <p className="study-upload-hint">
            Tap the + button to upload docs/pdf file.
          </p>

          <input
            ref={fileInput}
            className="study-file-input"
            type="file"
            accept=".pdf,.docx,.txt"
            multiple
            onChange={handleFileChange}
            aria-label="Choose a study document"
          />
        </section>

      ) : (

        <section
          className="study-library"
          aria-label="Study files"
        >
          <div className="study-library-section">
            <h2>Uploaded Files</h2>

            {uploadedFiles.length === 0 ? (
              <p className="study-library-empty">
                No uploaded files yet.
              </p>
            ) : (
              <ul className="study-library-list">
                {uploadedFiles.map((file) => (
                  <li
                    className="study-library-row"
                    key={file.id}
                  >
                    <span
                      className={`study-library-file-icon ${
                        file.fileName?.match(/\.pdf$/i)
                          ? "pdf"
                          : file.fileName?.match(/\.docx?$/i)
                            ? "document"
                            : ""
                      }`}
                      aria-hidden="true"
                    >
                      {file.fileName?.split(".").pop()?.toUpperCase() || "FILE"}
                    </span>

                    <span
                      className="study-library-name"
                      title={file.fileName}
                    >
                      {file.fileName}
                    </span>

                    <details
                      className="study-library-menu"
                      onMouseLeave={(event) => {
                        event.currentTarget.open = false;
                      }}
                    >
                      <summary
                        aria-label={`More options for ${file.fileName}`}
                      >
                        ⋮
                      </summary>

                      <div className="study-library-menu-items">
                        <button
                          type="button"
                          onClick={() => openGeneration(file)}
                        >
                          Generate
                        </button>

                        <button
                          type="button"
                          className="danger"
                          disabled={deletingFileId === file.id}
                          onClick={() => removeUploadedFile(file)}
                        >
                          {deletingFileId === file.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="study-library-section">
            <h2>Generated Files</h2>

            {generatedFiles.length === 0 ? (
              <p className="study-library-empty">
                Generated files will appear here.
              </p>
            ) : (
              <ul className="study-library-list">
                {generatedFiles.map((file) => (
                  <li
                    className="study-library-row"
                    key={file.id}
                  >
                    <span
                      className="study-library-file-icon"
                      aria-hidden="true"
                    >
                      PDF
                    </span>

                    <span
                      className="study-library-name"
                      title={file.name}
                    >
                      {file.name}
                    </span>

                    <details
                      className="study-library-menu"
                      onMouseLeave={(event) => {
                        event.currentTarget.open = false;
                      }}
                    >
                      <summary
                        aria-label={`More options for ${file.name}`}
                      >
                        ⋮
                      </summary>

                      <div className="study-library-menu-items">
                        <button
                          type="button"
                          disabled={downloadingReviewerId === file.id}
                          onClick={() => downloadReviewer(file)}
                        >
                          {downloadingReviewerId === file.id
                            ? "Downloading..."
                            : "Download"}
                        </button>

                        <button
                          type="button"
                          className="danger"
                          onClick={() => removeGeneratedFile(file)}
                        >
                          Delete
                        </button>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <input
            ref={fileInput}
            className="study-file-input"
            type="file"
            accept=".pdf,.docx,.txt"
            multiple
            onChange={handleFileChange}
            aria-label="Choose a study document"
          />
        </section>
      )}

      {/* ADD BUTTON */}
      <button
        className="study-floating-add"
        type="button"
        aria-label="Open document upload"
        title="Upload a document"
        disabled={libraryLoading}
        onClick={() => setUploadOpen(true)}
      >
        +
      </button>

      {/* CREATE OPTIONS */}
      {uploadOpen && createPortal(
        <div
          className="study-upload-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setUploadOpen(false);
            }
          }}
        >
          <section
            className="study-upload-dialog skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-dialog-title"
          >
            <ModalCloseButton onClick={() => setUploadOpen(false)} />

            <h2 id="study-dialog-title">
              What would you like to create?
            </h2>

            <p className="study-create-subtitle">
              Choose an option to get started
            </p>

            <button
              type="button"
              className="study-create-option"
              onClick={() => {
                setUploadOpen(false);
                setReviewerOpen(true);
              }}
            >
              <span
                className="study-create-icon skwela-modal-option-icon"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
                  <path d="M4 5.5v15A2.5 2.5 0 0 0 6.5 23H20" />
                </svg>
              </span>

              <span>
                <strong>Generate a reviewer</strong>
                <small>
                  Convert uploaded documents into summarized notes and reviewer
                </small>
              </span>
            </button>

            <button
              type="button"
              className="study-create-option"
              onClick={() => {
                setUploadOpen(false);
                resetQuizConfiguration();
                setQuizOpen(true);
              }}
            >
              <span
                className="study-create-icon green skwela-modal-option-icon"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M5 3h10l4 4v14H5z" />
                  <path d="M15 3v5h5M8 12h8M8 16h8" />
                </svg>
              </span>

              <span>
                <strong>Make a quiz</strong>
                <small>
                  Turn documents or topics into mock quiz and practice questions
                </small>
              </span>
            </button>

          </section>
        </div>,
        document.body
      )}

      {/* QUIZ MAKER */}
      {quizOpen && createPortal(
        <div
          className="study-upload-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setQuizOpen(false);
            }
          }}
        >
          <section
            className="study-quiz-dialog skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-quiz-title"
            aria-busy={quizGenerating}
          >
            <header className="study-quiz-header">
              <span
                className="study-quiz-icon skwela-modal-option-icon"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="m14 5 5 5M4 20l4.3-.9L19.6 7.8a2.1 2.1 0 0 0-3-3L5.3 16.1 4 20Z" />
                  <path d="m13.5 5.5 5 5" />
                </svg>
              </span>

              <div>
                <h2 id="study-quiz-title">
                  {generatedQuiz
                    ? "Practice Quiz"
                    : "Configure Practice Quiz"}
                </h2>

                <p>
                  {generatedQuiz
                    ? `${generatedQuiz.sourceName} · ${generatedQuiz.format} · ${generatedQuiz.difficulty} · ${generatedQuiz.questions.length} questions`
                    : "Customize your quiz to match your needs"}
                </p>
              </div>

              <ModalCloseButton onClick={() => setQuizOpen(false)} />
            </header>

            {generatedQuiz ? (

              <form
                className="study-quiz-run"
                onSubmit={(event) => {
                  event.preventDefault();
                  submitQuizAnswers();
                }}
              >
                {generatedQuiz.questions.map((question, index) => (
                  <fieldset
                    className="study-quiz-question"
                    key={`${index}-${question.prompt}`}
                  >
                    <legend>
                      <span>{index + 1}. </span>
                      {question.prompt}
                    </legend>

                    <div className="study-quiz-answers">
                      {question.options.map((option) => {
                        const selected =
                          quizAnswers[index] === option;

                        const isCorrect =
                          quizSubmitted &&
                          question.answer === option;

                        const isIncorrect =
                          quizSubmitted &&
                          selected &&
                          !isCorrect;

                        const answerClass = isCorrect
                          ? "correct"
                          : isIncorrect
                            ? "incorrect"
                            : "";

                        return (
                          <label
                            className={`study-quiz-answer ${answerClass} ${quizSubmitted ? "locked" : ""}`}
                            key={option}
                          >
                            <input
                              type="radio"
                              name={`question-${index}`}
                              value={option}
                              checked={selected}
                              disabled={quizSubmitted}
                              onChange={() =>
                                setQuizAnswers((answers) => ({
                                  ...answers,
                                  [index]: option,
                                }))
                              }
                            />

                            <span>{option}</span>
                          </label>
                        );
                      })}
                    </div>

                    {quizSubmitted && (
                      <div className="study-quiz-explanation">
                        <p>
                          <strong>Correct Answer:</strong>{" "}
                          {question.answer}
                        </p>

                        <p>
                          <strong>Explanation:</strong>{" "}
                          {question.explanation}
                        </p>
                      </div>
                    )}
                  </fieldset>
                ))}

                {quizSubmitted && (
                  <p
                    className="study-quiz-score"
                    role="status"
                  >
                    You scored {quizScore} out of{" "}
                    {generatedQuiz.questions.length}.
                  </p>
                )}

                {quizSubmitted ? (
                  <button
                    type="button"
                    className="study-quiz-generate"
                    onClick={() => setQuizOpen(false)}
                  >
                    Finish Quiz
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="study-quiz-generate"
                    disabled={
                      Object.keys(quizAnswers).length <
                      generatedQuiz.questions.length
                    }
                  >
                    Submit Answers
                  </button>
                )}
              </form>

            ) : (

              <>
                <div className="study-quiz-field">
                  <span>Source Material</span>

                  <input
                    ref={quizFileInput}
                    className="study-file-input"
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={handleQuizFileChange}
                    aria-label="Choose a PDF, DOCX, or TXT source"
                    disabled={quizGenerating}
                  />

                  <div className="study-quiz-upload-row">
                    {quizSourceFile ? (
                      <div className="study-quiz-upload study-quiz-upload-selected">
                        <span title={quizSourceFile.name}>
                          {quizSourceFile.name}
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="study-quiz-upload"
                        disabled={quizGenerating}
                        onClick={openQuizFilePicker}
                      >
                        <span>
                          Upload PDF, DOCX, or TXT (max 25 MB)
                        </span>

                        <strong>+</strong>
                      </button>
                    )}

                    {quizSourceFile && (
                      <button
                        type="button"
                        className="study-quiz-remove"
                        aria-label={`Remove ${quizSourceFile.name}`}
                        disabled={quizGenerating}
                        onClick={() => {
                          setQuizSourceFile(null);
                          setQuizUploadProgress(0);
                          setQuizError("");
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {quizSourceFile && (
                    <div className="study-quiz-upload-status">
                      <div className="study-quiz-upload-progress-row">
                        <div
                          className="study-quiz-upload-progress"
                          role="progressbar"
                          aria-label="Preparing quiz source"
                          aria-valuemin="0"
                          aria-valuemax="100"
                          aria-valuenow={quizUploadProgress}
                        >
                          <span
                            style={{
                              width: `${quizUploadProgress}%`,
                            }}
                          />
                        </div>

                        <strong>{quizUploadProgress}%</strong>
                      </div>

                      <small role="status">
                        {quizUploadProgress < 100
                          ? "Preparing file..."
                          : "File ready"}
                      </small>
                    </div>
                  )}
                </div>

                <fieldset className="study-quiz-field">
                  <legend>Question Format</legend>

                  <div className="study-quiz-options format">
                    {["MCQ", "True / False", "Mixed"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={
                          questionFormat === option ? "active" : ""
                        }
                        disabled={quizGenerating}
                        onClick={() => setQuestionFormat(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="study-quiz-field">
                  <legend>Number of Questions</legend>

                  <div className="study-quiz-options count">
                    {["5", "10", "15", "20"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={
                          questionCount === option ? "active" : ""
                        }
                        disabled={quizGenerating}
                        onClick={() => setQuestionCount(option)}
                      >
                        {option} Qs
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="study-quiz-field">
                  <legend>Difficulty Level</legend>

                  <div className="study-quiz-options difficulty">
                    {["Easy", "Moderate", "Challenging"].map((option) => (
                      <button
                        type="button"
                        key={option}
                        className={
                          difficulty === option ? "active" : ""
                        }
                        disabled={quizGenerating}
                        onClick={() => setDifficulty(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </fieldset>

                {quizError && (
                  <p className="study-quiz-error" role="alert">
                    {quizError}
                  </p>
                )}

                {quizGenerating && (
                  <p className="study-quiz-progress" role="status">
                    Reading your file and generating AI questions...
                  </p>
                )}

                <button
                  type="button"
                  className="study-quiz-generate"
                  disabled={
                    !quizSourceFile ||
                    quizUploadProgress < 100 ||
                    quizGenerating
                  }
                  onClick={handleGenerateQuiz}
                >
                  {quizGenerating
                    ? "Generating..."
                    : "⚡ Generate Mock Quiz"}
                </button>
              </>
            )}

          </section>
        </div>,
        document.body
      )}

      {/* REVIEWER UPLOAD */}
      {reviewerOpen && createPortal(
        <div
          className="study-upload-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              !uploadingFiles
            ) {
              setReviewerOpen(false);
            }
          }}
        >
          <section
            className="study-reviewer-dialog skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-reviewer-title"
          >
            <header className="study-reviewer-header">
              <h2 id="study-reviewer-title">
                Upload document for Reviewer
              </h2>

              <ModalCloseButton
                onClick={() => setReviewerOpen(false)}
                disabled={uploadingFiles}
              />
            </header>

            <button
              type="button"
              className="study-reviewer-drop"
              onClick={openFilePicker}
              disabled={uploadingFiles}
            >
              <span
                className="study-reviewer-cloud"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 8.5 4.8 4.8 0 0 1 17 18H7Z" />
                  <path d="m12 15 0-7m0 0-3 3m3-3 3 3" />
                </svg>
              </span>

              <strong>Upload PDF, DOCX, or TXT format</strong>

              <small>
                Click to choose documents (Max 20 MB)
              </small>

              <span className="study-reviewer-browse">
                Browse
              </span>
            </button>

            {files.length > 0 && (
              <div
                className="study-reviewer-files"
                aria-live="polite"
              >
                {files.map(({ file, progress }) => (
                  <div
                    className="study-reviewer-file"
                    key={`${file.name}-${file.size}-${file.lastModified}`}
                  >
                    <span className="study-reviewer-pdf">
                      {file.name.split(".").pop()?.toUpperCase()}
                    </span>

                    <div>
                      <strong>{file.name}</strong>

                      <div
                        className="study-reviewer-progress"
                        role="progressbar"
                        aria-label={`Preparing ${file.name}`}
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow={progress}
                      >
                        <span
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>

                      <small>
                        {Math.max(
                          0.1,
                          Math.round(
                            (file.size / 1024 / 1024) * 10
                          ) / 10
                        )} MB
                        {" · "}
                        {progress < 100
                          ? `Preparing ${progress}%`
                          : "Ready"}
                      </small>
                    </div>

                    {progress === 100 ? (
                      <span
                        className="study-reviewer-ready"
                        aria-label="Ready"
                      >
                        ✓
                      </span>
                    ) : (
                      <span
                        className="study-reviewer-spinner"
                        role="status"
                        aria-label={`Preparing ${progress}%`}
                      />
                    )}

                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      disabled={uploadingFiles}
                      onClick={() => removeFile(file)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {uploadingFiles && (
              <p className="study-generate-status" role="status">
                Uploading your files to Skwela...
              </p>
            )}

            <div className="skwela-modal-actions">
              <button
                type="button"
                className="study-reviewer-next"
                disabled={
                  files.length === 0 ||
                  files.some((file) => file.progress < 100) ||
                  uploadingFiles
                }
                onClick={addUploadedFiles}
              >
                {uploadingFiles ? "Uploading..." : "Add files"}
                <span>→</span>
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {/* REVIEWER GENERATION */}
      {generateOpen && createPortal(
        <div
          className="study-upload-overlay skwela-modal-overlay"
          onClick={(event) => {
            if (
              event.target === event.currentTarget &&
              !reviewerGenerating
            ) {
              setGenerateOpen(false);
            }
          }}
        >
          <section
            className="study-generate-dialog skwela-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-generate-title"
            aria-busy={reviewerGenerating}
          >
            <header className="study-generate-header">
              <h2 id="study-generate-title">
                Generate Reviewer
              </h2>

              <ModalCloseButton
                onClick={() => setGenerateOpen(false)}
                disabled={reviewerGenerating}
              />
            </header>

            <div className="study-generate-file">
              <span className="study-generate-pdf">
                {activeFile?.fileName?.split(".").pop()?.toUpperCase() || "FILE"}
              </span>

              <strong>
                {activeFile?.fileName || "No file selected"}
              </strong>
            </div>

            <div
              className="study-generate-arrow"
              aria-hidden="true"
            >
              ↓
            </div>

            <div className="study-generate-reviewer">
              <span>
                {activeFile?.fileName?.replace(/\.[^.]+$/, "") || "Document"}{" "}
                Reviewer.pdf
              </span>

              <strong
                className={
                  generateProgress === 100
                    ? "ready"
                    : "generating"
                }
                role="status"
              >
                {reviewerGenerating ? (
                  <>
                    <span
                      className="study-reviewer-spinner"
                      aria-hidden="true"
                    />
                    Generating...
                  </>
                ) : generateProgress === 100 ? (
                  "Ready!"
                ) : (
                  "Waiting"
                )}
              </strong>
            </div>

            {reviewerError && (
              <p className="study-quiz-error" role="alert">
                {reviewerError}
              </p>
            )}

            {reviewerGenerating && (
              <p className="study-generate-status" role="status">
                Downloading your document and generating your reviewer.
                This may take some time.
              </p>
            )}

            <div
              className="study-generate-progress"
              role="progressbar"
              aria-label="Reviewer generation progress"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={generateProgress}
            >
              <span className="study-generate-progress-track">
                <span
                  style={{
                    width: `${generateProgress}%`,
                  }}
                />
              </span>

              <small>{generateProgress}%</small>
            </div>

            <div className="skwela-modal-actions">
              {activeReviewer ? (
                <button
                  type="button"
                  className="study-generate-finish"
                  onClick={() => {
                    setGenerateOpen(false);
                    setActiveReviewer(null);
                    setActiveFile(null);
                  }}
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  className="study-generate-finish"
                  disabled={reviewerGenerating}
                  onClick={handleGenerateReviewer}
                >
                  {reviewerGenerating
                    ? "Generating..."
                    : "Generate Reviewer"}
                </button>
              )}
            </div>
          </section>
        </div>,
        document.body
      )}

    </main>
  );
}
