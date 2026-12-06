
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000"
).replace(/\/+$/, "");

console.log("Skwela API URL:", API_BASE_URL);

// ==========================================
// USER PROFILE CACHE
// ==========================================

const profileCache = new Map();
const profileRequests = new Map();
let profileCacheVersion = 0;

export function clearUserProfileCache() {
  profileCacheVersion += 1;
  profileCache.clear();
  profileRequests.clear();
}

// ==========================================
// SHARED API REQUEST
// ==========================================

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem("skwela_token");

  const {
    timeoutMs = 60000,
    signal,
    ...fetchOptions
  } = options;

  const isFormData =
    typeof FormData !== "undefined" &&
    fetchOptions.body instanceof FormData;

  const headers = {
    ...(!isFormData && {
      "Content-Type": "application/json",
    }),
    ...(token && {
      Authorization: `Bearer ${token}`,
    }),
    ...fetchOptions.headers,
  };

  const controller = new AbortController();

  let timedOut = false;

  const abortFromCaller = () => {
    controller.abort();
  };

  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", abortFromCaller, {
      once: true,
    });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(
      `${API_BASE_URL}${endpoint}`,
      {
        ...fetchOptions,
        headers,
        signal: controller.signal,
      }
    );

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const error = new Error(
        data?.message ||
        data?.title ||
        `Request failed with status ${response.status}.`
      );

      error.status = response.status;
      throw error;
    }

    return data;
  } catch (error) {
    if (error.status) {
      throw error;
    }

    if (timedOut) {
      const timeoutError = new Error(
        `The request to ${endpoint} timed out. Check your backend connection.`
      );

      timeoutError.name = "TimeoutError";
      timeoutError.status = 408;

      throw timeoutError;
    }

    if (signal?.aborted) {
      throw error;
    }

    throw new Error(
      `Cannot connect to the Skwela backend at ${API_BASE_URL}. Check your network connection and backend server.`
    );
  } finally {
    clearTimeout(timeoutId);

    signal?.removeEventListener(
      "abort",
      abortFromCaller
    );
  }
}

// ==========================================
// TEST BACKEND CONNECTION
// ==========================================

export async function testConnection() {
  return await apiRequest("/api/test");
}

// ==========================================
// USER PROFILE
// ==========================================

export async function getUserProfile() {
  const token = localStorage.getItem("skwela_token");

  if (!token) {
    return await apiRequest("/api/User/profile", {
      timeoutMs: 8000,
    });
  }

  if (profileCache.has(token)) {
    return profileCache.get(token);
  }

  if (profileRequests.has(token)) {
    return await profileRequests.get(token);
  }

  const cacheVersion = profileCacheVersion;

  const request = apiRequest("/api/User/profile", {
    timeoutMs: 8000,
  })
    .then((data) => {
      if (
        cacheVersion === profileCacheVersion &&
        data?.user?.id != null
      ) {
        profileCache.set(token, data);
      }

      return data;
    })
    .finally(() => {
      if (profileRequests.get(token) === request) {
        profileRequests.delete(token);
      }
    });

  profileRequests.set(token, request);

  return await request;
}

// ==========================================
// GOOGLE CLASSROOM
// ==========================================

export async function getGoogleClassroomStatus() {
  return await apiRequest("/api/GoogleClassroom/status");
}

export async function connectGoogleClassroom() {
  return await apiRequest("/api/GoogleClassroom/connect");
}

export async function getGoogleClassroomAssignments() {
  return await apiRequest("/api/GoogleClassroom/assignments");
}

export async function disconnectGoogleClassroom() {
  return await apiRequest("/api/GoogleClassroom/disconnect", {
    method: "DELETE",
  });
}

// ==========================================
// STUDY: GENERATE AI QUIZ
// ==========================================

export async function generateAIStudyQuiz({
  sourceText,
  format,
  count,
  difficulty,
}) {
  return await apiRequest("/api/StudyAI/quiz", {
    method: "POST",
    body: JSON.stringify({
      sourceText,
      format,
      count,
      difficulty,
    }),
  });
}

// ==========================================
// STUDY: GENERATE AI REVIEWER
// ==========================================

export async function generateAIReviewer(sourceText) {
  return await apiRequest("/api/StudyAI/reviewer", {
    method: "POST",
    body: JSON.stringify({
      sourceText,
    }),
  });
}

// ==========================================
// STUDY: GET UPLOADED FILES
// ==========================================

export async function getStudyFiles() {
  return await apiRequest("/api/Study/files");
}

// ==========================================
// STUDY: UPLOAD FILE
// ==========================================

export async function uploadStudyFile(file) {
  const formData = new FormData();

  formData.append("file", file);

  return await apiRequest("/api/Study/upload", {
    method: "POST",
    body: formData,
  });
}

// ==========================================
// STUDY: DOWNLOAD UPLOADED FILE
// ==========================================

export async function downloadStudyFile(id) {
  const token = localStorage.getItem("skwela_token");

  let response;

  try {
    response = await fetch(
      `${API_BASE_URL}/api/Study/files/${encodeURIComponent(id)}/download`,
      {
        headers: {
          ...(token && {
            Authorization: `Bearer ${token}`,
          }),
        },
        signal: AbortSignal.timeout(60000),
      }
    );
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("Study file download timed out.");
    }

    throw new Error(
      "Could not connect to the backend to download the file."
    );
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    const error = new Error(
      data?.message || "Could not download study file."
    );

    error.status = response.status;

    throw error;
  }

  return await response.blob();
}

// ==========================================
// STUDY: DELETE UPLOADED FILE
// ==========================================

export async function deleteStudyFile(id) {
  return await apiRequest(
    `/api/Study/files/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

// ==========================================
// STUDY: GET GENERATED REVIEWERS
// ==========================================

export async function getStudyReviewers() {
  return await apiRequest("/api/Study/reviewers");
}

// ==========================================
// STUDY: SAVE GENERATED REVIEWER
// ==========================================

export async function saveStudyReviewer(reviewer) {
  return await apiRequest("/api/Study/reviewers", {
    method: "POST",
    body: JSON.stringify(reviewer),
  });
}

// ==========================================
// STUDY: DOWNLOAD GENERATED REVIEWER PDF
// ==========================================

export async function downloadStudyReviewerPdf(id) {
  const token = localStorage.getItem("skwela_token");

  let response;

  try {
    response = await fetch(
      `${API_BASE_URL}/api/Study/reviewers/${encodeURIComponent(id)}/download`,
      {
        method: "GET",
        headers: {
          ...(token && {
            Authorization: `Bearer ${token}`,
          }),
        },
        signal: AbortSignal.timeout(60000),
      }
    );
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("Reviewer PDF download timed out.");
    }

    throw new Error(
      "Could not connect to the backend to download the reviewer."
    );
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    const error = new Error(
      data?.message || "Failed to download reviewer PDF."
    );

    error.status = response.status;

    throw error;
  }

  return await response.blob();
}

// ==========================================
// STUDY: DELETE GENERATED REVIEWER
// ==========================================

export async function deleteStudyReviewer(id) {
  return await apiRequest(
    `/api/Study/reviewers/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

// ==========================================
// GWA: GET ALL SAVED RECORDS
// ==========================================

export async function getGwaRecords() {
  return await apiRequest("/api/Gwa");
}

// ==========================================
// GWA: GET ONE SAVED RECORD
// ==========================================

export async function getGwaRecord(id) {
  return await apiRequest(
    `/api/Gwa/${encodeURIComponent(id)}`
  );
}

// ==========================================
// GWA: SAVE A GWA RECORD
// ==========================================

export async function saveGwaRecord(record) {
  return await apiRequest("/api/Gwa", {
    method: "POST",
    body: JSON.stringify(record),
  });
}

// ==========================================
// GWA: DELETE A GWA RECORD
// ==========================================

export async function deleteGwaRecord(id) {
  return await apiRequest(
    `/api/Gwa/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

// ==========================================
// GET CURRENT USER ID
// ==========================================

export async function getCurrentUserId() {
  const data = await getUserProfile();

  const userId = data?.user?.id;

  if (userId == null) {
    throw new Error(
      "Unable to identify the logged-in user."
    );
  }

  return String(userId);
}
