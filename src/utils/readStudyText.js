import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function readStudyText(file) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  let text;

  if (extension === "txt") {
    text = await file.text();
  } else if (extension === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    try {
      const pages = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
      }
      text = pages.join("\n");
    } finally {
      await pdf.destroy();
    }
  } else if (extension === "docx") {
    const { default: mammoth } = await import("mammoth/mammoth.browser.js");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    text = result.value;
  } else {
    throw new Error("Choose a PDF, DOCX, or TXT file. Legacy DOC files are not supported.");
  }

  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (!normalizedText) {
    throw new Error("No readable text was found in that file. Scanned documents need OCR first.");
  }

  return normalizedText;
}
