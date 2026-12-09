
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// CTU grade-sheet columns:
// CODE | SUBJECT | DESCRIPTION | UNIT | TIME | DAY | ROOM | GRADE
const COLUMN_BOUNDARIES = [
  0.101,
  0.196,
  0.515,
  0.589,
  0.746,
  0.840,
  0.902,
];

function getColumnIndex(x, pageLeft, pageWidth) {
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) {
    return 0;
  }

  const position = (x - pageLeft) / pageWidth;

  for (
    let index = 0;
    index < COLUMN_BOUNDARIES.length;
    index += 1
  ) {
    if (position < COLUMN_BOUNDARIES[index]) {
      return index;
    }
  }

  return COLUMN_BOUNDARIES.length;
}

// Group PDF text items by their vertical position.
function groupPdfItemsByLine(items, tolerance = 3) {
  const sorted = [...items].sort((a, b) => b.y - a.y);
  const lines = [];

  for (const item of sorted) {
    let closestLine = null;
    let smallestDifference = Infinity;

    for (const line of lines) {
      const difference = Math.abs(line.y - item.y);

      if (
        difference <= tolerance &&
        difference < smallestDifference
      ) {
        closestLine = line;
        smallestDifference = difference;
      }
    }

    if (!closestLine) {
      lines.push({
        y: item.y,
        items: [item],
      });
    } else {
      closestLine.items.push(item);

      closestLine.y =
        closestLine.items.reduce(
          (total, current) => total + current.y,
          0
        ) / closestLine.items.length;
    }
  }

  return lines.sort((a, b) => b.y - a.y);
}

// Preserve the original PDF table columns.
function formatPdfPageWithColumns(content, page) {
  const pageLeft = page.view[0];
  const pageWidth = page.view[2] - page.view[0];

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
      text: item.str.trim(),
    }));

  const lines = groupPdfItemsByLine(items);

  return lines
    .map((line) => {
      const columns = Array.from(
        { length: 8 },
        () => []
      );

      for (const item of line.items) {
        const columnIndex = getColumnIndex(
          item.x,
          pageLeft,
          pageWidth
        );

        columns[columnIndex].push(item);
      }

      return columns
        .map((column) =>
          column
            .sort((a, b) => a.x - b.x)
            .map((item) => item.text)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        )
        .join("\t");
    })
    .join("\n");
}

// Group OCR words by their vertical position.
function groupOcrWordsByLine(words, tolerance = 12) {
  const validWords = (words || []).filter(
    (word) =>
      word.text?.trim() &&
      word.bbox &&
      Number.isFinite(word.bbox.x0) &&
      Number.isFinite(word.bbox.y0) &&
      Number.isFinite(word.bbox.y1)
  );

  const sorted = [...validWords].sort(
    (a, b) =>
      (a.bbox.y0 + a.bbox.y1) / 2 -
      (b.bbox.y0 + b.bbox.y1) / 2
  );

  const lines = [];

  for (const word of sorted) {
    const centerY =
      (word.bbox.y0 + word.bbox.y1) / 2;

    let closestLine = null;
    let smallestDifference = Infinity;

    for (const line of lines) {
      const difference = Math.abs(line.y - centerY);

      if (
        difference <= tolerance &&
        difference < smallestDifference
      ) {
        closestLine = line;
        smallestDifference = difference;
      }
    }

    if (!closestLine) {
      lines.push({
        y: centerY,
        words: [word],
      });
    } else {
      closestLine.words.push(word);

      lineUpdate(closestLine);
    }
  }

  return lines.sort((a, b) => a.y - b.y);
}

function lineUpdate(line) {
  line.y =
    line.words.reduce(
      (total, word) =>
        total +
        (word.bbox.y0 + word.bbox.y1) / 2,
      0
    ) / line.words.length;
}

// Convert OCR word positions into tab-separated columns.
function formatOcrWithColumns(words, imageWidth) {
  if (
    !Number.isFinite(imageWidth) ||
    imageWidth <= 0
  ) {
    return "";
  }

  const lines = groupOcrWordsByLine(words);

  return lines
    .map((line) => {
      const columns = Array.from(
        { length: 8 },
        () => []
      );

      for (const word of line.words) {
        const columnIndex = getColumnIndex(
          word.bbox.x0,
          0,
          imageWidth
        );

        columns[columnIndex].push(word);
      }

      return columns
        .map((column) =>
          column
            .sort(
              (a, b) => a.bbox.x0 - b.bbox.x0
            )
            .map((word) => word.text.trim())
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        )
        .join("\t");
    })
    .join("\n");
}

async function createOcrWorker() {
  const { createWorker } = await import("tesseract.js");

  return createWorker("eng");
}

// Recognize uploaded images.
// Enlarge the image before OCR to improve text recognition.
async function recognizeImage(image, preserveLayout = false) {
  const worker = await createOcrWorker();

  let bitmap = null;
  let canvas = null;

  try {
    bitmap = await createImageBitmap(image);

    canvas = document.createElement("canvas");

    canvas.width = bitmap.width * 3;
    canvas.height = bitmap.height * 3;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error(
        "Unable to prepare the image for OCR."
      );
    }

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";

    context.drawImage(
      bitmap,
      0,
      0,
      canvas.width,
      canvas.height
    );

    const result = await worker.recognize(canvas);

    if (
      preserveLayout &&
      result.data.words?.length
    ) {
      return formatOcrWithColumns(
        result.data.words,
        canvas.width
      );
    }

    return result.data.text;
  } finally {
    bitmap?.close();

    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }

    await worker.terminate();
  }
}

// Recognize scanned PDF pages.
async function recognizePdfPage(
  page,
  worker,
  preserveLayout = false
) {
  const viewport = page.getViewport({
    scale: 2,
  });

  const canvas = document.createElement("canvas");

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(
      "Unable to prepare the PDF page for OCR."
    );
  }

  try {
    await page.render({
      canvasContext: context,
      viewport,
    }).promise;

    const result = await worker.recognize(canvas);

    if (
      preserveLayout &&
      result.data.words?.length
    ) {
      return formatOcrWithColumns(
        result.data.words,
        canvas.width
      );
    }

    return result.data.text;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// Main text extraction function.
export async function readStudyText(
  file,
  { preserveLayout = false } = {}
) {
  if (!file) {
    throw new Error("No file was selected.");
  }

  const extension = file.name
    .split(".")
    .pop()
    ?.toLowerCase();

  let text = "";

  // TXT
  if (extension === "txt") {
    text = await file.text();
  }

  // JPG, JPEG, PNG, WEBP
  else if (
    ["jpg", "jpeg", "png", "webp"].includes(extension)
  ) {
    text = await recognizeImage(
      file,
      preserveLayout
    );
  }

  // PDF
  else if (extension === "pdf") {
    const pdfjs = await import("pdfjs-dist");

    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
    });

    let ocrWorker = null;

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

        const pageItems = content.items.filter(
          (item) =>
            "str" in item &&
            item.str.trim() &&
            item.transform
        );

        let pageText = "";

        if (pageItems.length > 0) {
          pageText = preserveLayout
            ? formatPdfPageWithColumns(content, page)
            : pageItems
                .map((item) => item.str)
                .join(" ");
        } else {
          if (!ocrWorker) {
            ocrWorker = await createOcrWorker();
          }

          pageText = await recognizePdfPage(
            page,
            ocrWorker,
            preserveLayout
          );
        }

        pages.push(pageText);
      }

      text = pages.join("\n");
    } finally {
      if (ocrWorker) {
        await ocrWorker.terminate();
      }

      await loadingTask.destroy();
    }
  }

  // DOCX
  else if (extension === "docx") {
    const { default: mammoth } = await import(
      "mammoth/mammoth.browser.js"
    );

    const result = await mammoth.extractRawText({
      arrayBuffer: await file.arrayBuffer(),
    });

    text = result.value;
  }

  // Unsupported file
  else {
    throw new Error(
      "Choose a JPG, JPEG, PNG, WEBP, PDF, DOCX, or TXT file."
    );
  }

  // Normalize extracted text while preserving columns.
  const normalizedText = text
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => {
      if (preserveLayout) {
        return line
          .split("\t")
          .map((cell) =>
            cell.replace(/\s+/g, " ").trim()
          )
          .join("\t");
      }

      return line.replace(/\s+/g, " ").trim();
    })
    .filter((line) =>
      line.replace(/\t/g, "").trim()
    )
    .join("\n");

  if (!normalizedText.trim()) {
    throw new Error(
      "No readable text was found. Make sure the document is clear."
    );
  }

  return normalizedText;
}
