
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// Group PDF text items by nearby vertical coordinates.
// This prevents small baseline differences from splitting
// one table row into several separate lines.
function pageTextWithLayout(content) {
  const items = content.items
    .filter(
      (item) =>
        "str" in item &&
        item.str.trim() &&
        item.transform
    )
    .map((item) => ({
      x: item.transform[4],
      y: item.transform[5],
      text: item.str,
    }))
    .sort((a, b) => {
      if (Math.abs(b.y - a.y) > 3) {
        return b.y - a.y;
      }

      return a.x - b.x;
    });

  const lines = [];

  for (const item of items) {
    let currentLine = lines[lines.length - 1];

    if (
      !currentLine ||
      Math.abs(currentLine.y - item.y) > 3
    ) {
      currentLine = {
        y: item.y,
        items: [],
      };

      lines.push(currentLine);
    }

    currentLine.items.push(item);
  }

  return lines
    .sort((a, b) => b.y - a.y)
    .map((line) =>
      line.items
        .sort((a, b) => a.x - b.x)
        .map((item) => item.text)
        .join(" ")
    )
    .join("\n");
}

// OCR helper for images.
async function recognizeImage(image) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");

  try {
    const result = await worker.recognize(image);
    return result.data.text;
  } finally {
    await worker.terminate();
  }
}

// OCR fallback for scanned PDF pages that contain no
// selectable text.
async function recognizeScannedPdf(pdf) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");

  const pages = [];

  try {
    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber += 1
    ) {
      const page = await pdf.getPage(pageNumber);

      const viewport = page.getViewport({
        scale: 2,
      });

      const canvas = document.createElement("canvas");

      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      const context = canvas.getContext("2d");

      if (!context) {
        throw new Error("Unable to prepare the PDF page for OCR.");
      }

      await page.render({
        canvasContext: context,
        viewport,
      }).promise;

      const result = await worker.recognize(canvas);

      pages.push(result.data.text);

      canvas.width = 0;
      canvas.height = 0;
    }

    return pages.join("\n");
  } finally {
    await worker.terminate();
  }
}

export async function readStudyText(
  file,
  { preserveLayout = false } = {}
) {
  const extension = file.name.split(".").pop()?.toLowerCase();

  let text = "";

  if (extension === "txt") {
    text = await file.text();

  } else if (
    ["jpg", "jpeg", "png", "webp"].includes(extension)
  ) {
    text = await recognizeImage(file);

  } else if (extension === "pdf") {
    const pdfjs = await import("pdfjs-dist");

    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });

    try {
      const pdf = await loadingTask.promise;
      const pages = [];

      for (
        let pageNumber = 1;
        pageNumber <= pdf.numPages;
        pageNumber += 1
      ) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();

        const pageText = preserveLayout
          ? pageTextWithLayout(content)
          : content.items
              .map((item) =>
                "str" in item ? item.str : ""
              )
              .join(" ");

        pages.push(pageText);
      }

      text = pages.join("\n");

      // Use OCR when the PDF has no selectable text.
      if (!text.replace(/\s/g, "")) {
        text = await recognizeScannedPdf(pdf);
      }
    } finally {
      await loadingTask.destroy();
    }

  } else if (extension === "docx") {
    const { default: mammoth } = await import(
      "mammoth/mammoth.browser.js"
    );

    const result = await mammoth.extractRawText({
      arrayBuffer: await file.arrayBuffer(),
    });

    text = result.value;

  } else {
    throw new Error(
      "Choose a JPG, JPEG, PNG, WEBP, PDF, DOCX, or TXT file."
    );
  }

  const normalizedText = preserveLayout
    ? text
        .replace(/\r/g, "\n")
        .split("\n")
        .map((line) =>
          line.replace(/\s+/g, " ").trim()
        )
        .filter(Boolean)
        .join("\n")
    : text.replace(/\s+/g, " ").trim();

  if (!normalizedText) {
    throw new Error(
      "No readable text was found. Make sure the image or document is clear."
    );
  }

  return normalizedText;
}
