
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

function pageTextWithLayout(content) {
  const lines = new Map();

  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim() || !item.transform) continue;

    const y = Math.round(item.transform[5]);
    const line = lines.get(y) || [];
    line.push({ x: item.transform[4], text: item.str });
    lines.set(y, line);
  }

  return Array.from(lines.entries())
    .sort(([firstY], [secondY]) => secondY - firstY)
    .map(([, line]) =>
      line
        .sort((first, second) => first.x - second.x)
        .map((item) => item.text)
        .join(" ")
    )
    .join("\n");
}

export async function readStudyText(file, { preserveLayout = false } = {}) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  let text = "";

  if (extension === "txt") {
    text = await file.text();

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

        pages.push(
          preserveLayout
            ? pageTextWithLayout(content)
            : content.items
                .map((item) => ("str" in item ? item.str : ""))
                .join(" ")
        );
      }

      text = pages.join("\n");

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
      "Choose a PDF, DOCX, or TXT file. Legacy DOC files are not supported."
    );
  }

  const normalizedText = preserveLayout
    ? text
        .split(/\r?\n/)
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n")
    : text.replace(/\s+/g, " ").trim();

  if (!normalizedText) {
    throw new Error(
      "No readable text was found in that file. Scanned documents need OCR first."
    );
  }

  return normalizedText;
}
