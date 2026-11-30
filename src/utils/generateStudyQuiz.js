const STOP_WORDS = new Set([
  "about", "after", "again", "also", "and", "are", "because", "been", "before",
  "being", "between", "both", "could", "does", "during", "each", "from", "have",
  "into", "more", "most", "other", "over", "same", "should", "some", "such",
  "than", "that", "their", "there", "these", "they", "this", "those", "through",
  "under", "very", "what", "when", "where", "which", "while", "with", "would",
]);

function getTerms(text) {
  const matches = text.match(/\b[A-Za-z][A-Za-z'-]{3,}\b/g) || [];
  return [...new Set(
    matches
      .map((term) => term.toLowerCase())
      .filter((term) => !STOP_WORDS.has(term)),
  )];
}

function replaceTerm(sentence, term, replacement) {
  return sentence.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), replacement);
}

function createMultipleChoiceQuestion(sentence, target, allTerms) {
  const sentenceTerms = new Set(getTerms(sentence));
  const distractors = allTerms.filter((term) => term !== target && !sentenceTerms.has(term));
  const options = [target, ...distractors.slice(0, 3)];
  for (const fallback of ["Not stated in the document", "None of the above"]) {
    if (options.length >= 4) break;
    options.push(fallback);
  }
  for (let index = options.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [options[index], options[swapIndex]] = [options[swapIndex], options[index]];
  }

  return {
    type: "MCQ",
    prompt: `Complete the statement: ${replaceTerm(sentence, target, "_____")}`,
    options,
    answer: target,
  };
}

function createTrueFalseQuestion(sentence, target, allTerms, index) {
  const sentenceTerms = new Set(getTerms(sentence));
  const alternative = allTerms.find((term) => term !== target && !sentenceTerms.has(term));
  const makeFalse = index % 2 === 1 && Boolean(alternative);

  return {
    type: "True / False",
    prompt: makeFalse ? replaceTerm(sentence, target, alternative) : sentence,
    options: ["True", "False"],
    answer: makeFalse ? "False" : "True",
  };
}

export function generateStudyQuiz(text, { format, count, difficulty }) {
  const sentences = (text.match(/[^.!?\n]+[.!?]?/g) || [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => (sentence.match(/\b[\w'-]+\b/g) || []).length >= 6);
  const allTerms = getTerms(text);
  const minimumTermLength = difficulty === "Easy" ? 4 : difficulty === "Challenging" ? 6 : 5;
  const questionSeeds = sentences
    .map((sentence) => {
      const candidates = (sentence.match(/\b[A-Za-z][A-Za-z'-]{3,}\b/g) || [])
        .filter((term) => !STOP_WORDS.has(term.toLowerCase()));
      const target = candidates.find((term) => term.length >= minimumTermLength) || candidates[0];
      return target ? { sentence, target: target.toLowerCase() } : null;
    })
    .filter(Boolean);

  if (questionSeeds.length < count) {
    throw new Error(
      `This document has enough text for ${questionSeeds.length} questions. Choose fewer questions or upload a longer document.`,
    );
  }

  return questionSeeds.slice(0, count).map(({ sentence, target }, index) => {
    const questionFormat = format === "Mixed"
      ? (index % 2 === 0 ? "MCQ" : "True / False")
      : format;

    return questionFormat === "True / False"
      ? createTrueFalseQuestion(sentence, target, allTerms, index)
      : createMultipleChoiceQuestion(sentence, target, allTerms);
  });
}
