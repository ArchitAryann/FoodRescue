// ==========================================
// AI FOOD SCANNER MODULE
// Integrates Gemini Vision recognition with the existing FoodRescue donation form
// ==========================================

(function () {
  const dropzone = document.getElementById("scannerDropzone");
  if (!dropzone) return; // Only runs on pages containing the AI Food Scanner

  const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
  const ALLOWED_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ]);
  const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
  const REQUEST_TIMEOUT_MS = 30000;

  // DOM references
  const fileInput = document.getElementById("foodPhoto");
  const cameraInput = document.getElementById("foodPhotoCamera");
  const browsePhotoBtn = document.getElementById("browsePhotoBtn");
  const capturePhotoBtn = document.getElementById("capturePhotoBtn");

  const previewSection = document.getElementById("scannerPreview");
  const previewImage = document.getElementById("previewImage");
  const previewFilename = document.getElementById("previewFilename");
  const previewMeta = document.getElementById("previewMeta");
  const visualScreeningToggle = document.getElementById("visualScreeningToggle");
  const analyseFoodBtn = document.getElementById("analyseFoodBtn");
  const replacePhotoBtn = document.getElementById("replacePhotoBtn");
  const removePhotoBtn = document.getElementById("removePhotoBtn");

  const errorBanner = document.getElementById("scannerError");
  const errorTitle = document.getElementById("scannerErrorTitle");
  const errorMessage = document.getElementById("scannerErrorMessage");
  const dismissErrorBtn = document.getElementById("dismissScannerError");

  const loadingPanel = document.getElementById("scannerLoading");
  const cancelAnalysisBtn = document.getElementById("cancelAnalysisBtn");

  const resultsPanel = document.getElementById("scannerResults");
  const resultsHeading = document.getElementById("resultsHeading");
  const resultsTimestamp = document.getElementById("resultsTimestamp");
  const resultsCategoryChip = document.getElementById("resultsCategoryChip");
  const uncertaintyBox = document.getElementById("uncertaintyBox");
  const uncertaintyMessage = document.getElementById("uncertaintyMessage");
  const resultsGrid = document.getElementById("resultsGrid");
  const resultsImage = document.getElementById("resultsImage");
  const resultsSuggestedName = document.getElementById("resultsSuggestedName");
  const resultsDescription = document.getElementById("resultsDescription");
  const detectedItemsList = document.getElementById("detectedItemsList");
  const screeningPanel = document.getElementById("screeningPanel");
  const screeningTitle = document.getElementById("screeningTitle");
  const screeningSubtitle = document.getElementById("screeningSubtitle");
  const screeningObservationsList = document.getElementById("screeningObservationsList");
  const safetyDisclaimerText = document.getElementById("safetyDisclaimerText");
  const useAiResultsBtn = document.getElementById("useAiResultsBtn");
  const analyseAnotherBtn = document.getElementById("analyseAnotherBtn");

  // Camera modal elements
  const cameraModal = document.getElementById("cameraModal");
  const cameraVideo = document.getElementById("cameraVideo");
  const cameraError = document.getElementById("cameraError");
  const snapPhotoBtn = document.getElementById("snapPhotoBtn");
  const closeCameraBtn = document.getElementById("closeCameraBtn");
  const cancelCameraBtn = document.getElementById("cancelCameraBtn");

  // Donation form references (only AI-suggested fields may be filled)
  const donationFormCard = document.getElementById("donationFormCard");
  const foodNameInput = document.getElementById("foodName");
  const categorySelect = document.getElementById("category");
  const descriptionInput = document.getElementById("description");
  const quantityInput = document.getElementById("quantity");
  const aiAppliedBanner = document.getElementById("aiAppliedBanner");
  const clearAiBannerBtn = document.getElementById("clearAiBannerBtn");
  const foodNameAiBadge = document.getElementById("foodNameAiBadge");
  const categoryAiBadge = document.getElementById("categoryAiBadge");
  const descriptionAiBadge = document.getElementById("descriptionAiBadge");

  // State
  let selectedFile = null;
  let selectedDataUrl = "";
  let selectedBase64 = "";
  let selectedMime = "";
  let selectedFingerprint = "";
  let selectedThumbnail = "";
  let currentResult = null;
  let pendingAppliedMetadata = null;
  let activeAbortController = null;
  let cameraStream = null;
  const resultCache = new Map();

  // ==========================================
  // HELPERS
  // ==========================================

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function showError(title, message) {
    errorTitle.textContent = title;
    errorMessage.textContent = message;
    errorBanner.hidden = false;
  }

  function clearError() {
    errorBanner.hidden = true;
    errorMessage.textContent = "";
  }

  function cancelOngoingRequest() {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    loadingPanel.hidden = true;
    analyseFoodBtn.disabled = false;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read the selected image file."));
      reader.readAsDataURL(file);
    });
  }

  function getImageDimensions(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  // Creates a compact thumbnail (~320px wide) suitable for optional localStorage metadata
  function createCompactThumbnail(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 320;
          const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve("");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.65));
        } catch {
          resolve("");
        }
      };
      img.onerror = () => resolve("");
      img.src = dataUrl;
    });
  }

  function normalizeClientMime(file) {
    const type = String(file.type || "").toLowerCase();
    if (type === "image/jpg") return "image/jpeg";
    if (type) return type;
    const extMatch = String(file.name || "").toLowerCase().match(/\.(jpe?g|png|webp)$/);
    if (!extMatch) return "";
    if (extMatch[1] === "png") return "image/png";
    if (extMatch[1] === "webp") return "image/webp";
    return "image/jpeg";
  }

  function validateFile(file) {
    if (!file) {
      return "Please select a food photograph to upload.";
    }
    const mime = normalizeClientMime(file);
    const hasValidType = mime && ALLOWED_TYPES.has(mime);
    const hasValidExt = ALLOWED_EXTENSIONS.test(file.name || "");
    if (!hasValidType || (file.name && !hasValidExt && !ALLOWED_TYPES.has(String(file.type || "").toLowerCase()))) {
      return "Unsupported file format. Please upload a JPEG, JPG, PNG, or WEBP photograph.";
    }
    if (file.size === 0) {
      return "The selected file is empty. Please choose another image.";
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return `This image is ${formatBytes(file.size)}, which exceeds the 8 MB limit. Please upload a smaller photograph.`;
    }
    return null;
  }

  async function handleSelectedFile(file) {
    clearError();
    cancelOngoingRequest();

    const validationError = validateFile(file);
    if (validationError) {
      showError("Invalid image file", validationError);
      return;
    }

    let dataUrl;
    try {
      dataUrl = await readFileAsDataUrl(file);
    } catch (err) {
      showError("File read error", err.message);
      return;
    }

    const parts = dataUrl.split(",");
    if (parts.length < 2 || !parts[1]) {
      showError("File read error", "Could not decode the selected image. Please try a different file.");
      return;
    }

    selectedFile = file;
    selectedDataUrl = dataUrl;
    selectedBase64 = parts[1];
    selectedMime = normalizeClientMime(file);
    selectedFingerprint = `${file.name}:${file.size}:${file.lastModified}:${selectedBase64.slice(0, 64)}`;
    currentResult = null;

    // Show preview
    previewImage.src = dataUrl;
    previewFilename.textContent = file.name || "captured-food.jpg";
    previewMeta.textContent = `${formatBytes(file.size)} • ${selectedMime.replace("image/", "").toUpperCase()}`;

    const [dims, thumb] = await Promise.all([
      getImageDimensions(dataUrl),
      createCompactThumbnail(dataUrl),
    ]);
    // Guard against user removing/replacing image while decoding
    if (selectedDataUrl !== dataUrl) return;

    if (dims) {
      previewMeta.textContent = `${dims.width}×${dims.height}px • ${formatBytes(file.size)} • ${selectedMime.replace("image/", "").toUpperCase()}`;
    }
    selectedThumbnail = thumb;

    dropzone.hidden = true;
    previewSection.hidden = false;
    resultsPanel.hidden = true;
    analyseFoodBtn.disabled = false;
  }

  function resetScanner(keepFormValues) {
    cancelOngoingRequest();
    clearError();
    selectedFile = null;
    selectedDataUrl = "";
    selectedBase64 = "";
    selectedMime = "";
    selectedFingerprint = "";
    selectedThumbnail = "";
    currentResult = null;
    fileInput.value = "";
    cameraInput.value = "";
    previewImage.removeAttribute("src");
    resultsImage.removeAttribute("src");
    previewSection.hidden = true;
    resultsPanel.hidden = true;
    dropzone.hidden = false;

    if (!keepFormValues) {
      pendingAppliedMetadata = null;
    }
  }

  // ==========================================
  // RENDER RECOGNITION RESULTS (SAFE DOM)
  // ==========================================

  function renderConfidenceBar(confidence) {
    const percent = Math.round(Math.min(1, Math.max(0, Number(confidence) || 0)) * 100);
    const wrap = document.createElement("div");
    wrap.className = "confidence-row";

    const label = document.createElement("span");
    label.className = "confidence-label";
    label.textContent = `Model estimate: ${percent}%`;

    const track = document.createElement("div");
    track.className = "confidence-track";
    const fill = document.createElement("div");
    fill.className = "confidence-fill";
    if (percent < 60) {
      fill.classList.add("low");
    } else if (percent < 80) {
      fill.classList.add("medium");
    }
    fill.style.width = percent + "%";
    track.appendChild(fill);

    wrap.appendChild(label);
    wrap.appendChild(track);
    return wrap;
  }

  function renderResults(data) {
    currentResult = data;
    resultsImage.src = selectedDataUrl;

    const timestampText = data.analyzed_at
      ? "Analysed at " + new Date(data.analyzed_at).toLocaleString()
      : "";
    resultsTimestamp.textContent = timestampText;
    resultsCategoryChip.textContent = data.overall_category || "Other";

    if (data.disclaimer) {
      safetyDisclaimerText.textContent = data.disclaimer;
    }

    // Clear previous items
    detectedItemsList.textContent = "";
    screeningObservationsList.textContent = "";

    if (!data.is_food_recognizable || !Array.isArray(data.food_items) || data.food_items.length === 0) {
      resultsHeading.textContent = "Photo Needs Review";
      uncertaintyBox.hidden = false;
      uncertaintyMessage.textContent =
        data.uncertainty_message ||
        "We could not confidently identify the food in this photograph. Please try a clearer image or enter the details manually.";
      resultsGrid.hidden = true;
      useAiResultsBtn.disabled = true;
      useAiResultsBtn.hidden = true;
    } else {
      resultsHeading.textContent =
        data.food_items.length > 1
          ? `Recognition Results (${data.food_items.length} items detected)`
          : "Recognition Results";
      uncertaintyBox.hidden = true;
      resultsGrid.hidden = false;
      useAiResultsBtn.disabled = false;
      useAiResultsBtn.hidden = false;

      resultsSuggestedName.textContent = data.suggested_name || data.name || "";
      resultsDescription.textContent = data.suggested_description || "";

      data.food_items.forEach((item) => {
        const card = document.createElement("div");
        card.className = "detected-item-card";

        const top = document.createElement("div");
        top.className = "detected-item-top";

        const nameEl = document.createElement("strong");
        nameEl.textContent = item.name;

        const catEl = document.createElement("span");
        catEl.className = "item-category-tag";
        catEl.textContent = item.category;

        top.appendChild(nameEl);
        top.appendChild(catEl);

        const descEl = document.createElement("p");
        descEl.className = "detected-item-desc";
        descEl.textContent = item.description;

        card.appendChild(top);
        card.appendChild(descEl);
        card.appendChild(renderConfidenceBar(item.confidence));

        detectedItemsList.appendChild(card);
      });
    }

    // Visual Screening Panel
    if (data.visual_screening_enabled) {
      screeningPanel.hidden = false;
      const obs = Array.isArray(data.visual_observations) ? data.visual_observations : [];
      if (obs.length > 0) {
        screeningPanel.className = "screening-panel screening-warning";
        screeningTitle.textContent = "Visual Observations Requiring Manual Inspection";
        screeningSubtitle.textContent =
          "The model noted the following visible characteristics. Please inspect the food closely before deciding whether it is suitable for donation.";
        obs.forEach((text) => {
          const li = document.createElement("li");
          li.textContent = text;
          screeningObservationsList.appendChild(li);
        });
      } else {
        screeningPanel.className = "screening-panel screening-neutral";
        screeningTitle.textContent = "Visual Screening Observations";
        screeningSubtitle.textContent =
          data.is_food_recognizable
            ? "No obvious surface concerns (mold-like growth, unusual discoloration, damaged packaging, or foreign objects) were flagged in this photo. Manual physical inspection is still required."
            : "Manual inspection is required because the photograph could not be clearly analysed.";
      }
    } else {
      screeningPanel.hidden = true;
    }

    resultsPanel.hidden = false;
    resultsPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ==========================================
  // CALL BACKEND GEMINI VISION ENDPOINT
  // ==========================================

  async function analyseSelectedImage() {
    clearError();

    if (!selectedBase64 || !selectedMime) {
      showError("No image selected", "Please upload or capture a food photograph before analysing.");
      return;
    }

    const includeVisualScreening = Boolean(visualScreeningToggle.checked);
    const cacheKey = `${selectedFingerprint}|screen:${includeVisualScreening}`;

    // Avoid sending duplicate API calls for the exact same image + screening setting
    if (resultCache.has(cacheKey)) {
      renderResults(resultCache.get(cacheKey));
      return;
    }

    cancelOngoingRequest();
    const controller = new AbortController();
    activeAbortController = controller;
    const timeoutId = setTimeout(() => {
      controller.abort("timeout");
    }, REQUEST_TIMEOUT_MS);

    loadingPanel.hidden = false;
    resultsPanel.hidden = true;
    analyseFoodBtn.disabled = true;

    try {
      const apiBase = (window.FOODRESCUE_API_BASE || "").replace(/\/+$/, "");
      const response = await fetch(apiBase + "/api/analyze-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: selectedBase64,
          mediaType: selectedMime,
          includeVisualScreening,
        }),
        signal: controller.signal,
      });

      let payload = {};
      try {
        payload = await response.json();
      } catch {
        throw new Error("The server returned an unexpected response. Please try again or enter details manually.");
      }

      if (controller.signal.aborted) return;

      if (!response.ok) {
        const message =
          payload.message ||
          "Unable to analyse this image right now. You can continue creating your donation manually.";
        showError("AI analysis failed", message);
        return;
      }

      resultCache.set(cacheKey, payload);
      renderResults(payload);
    } catch (err) {
      if (err && err.name === "AbortError") {
        if (controller.signal.reason === "timeout") {
          showError(
            "Request timed out",
            "Analysing the photo took too long. Please try again with a smaller image or enter donation details manually."
          );
        }
        return;
      }
      showError(
        "Network error",
        err?.message || "Could not reach the server. Please check your connection or enter donation details manually."
      );
    } finally {
      clearTimeout(timeoutId);
      if (activeAbortController === controller) {
        activeAbortController = null;
        loadingPanel.hidden = true;
        analyseFoodBtn.disabled = false;
      }
    }
  }

  // ==========================================
  // TRANSFER AI RESULTS TO DONATION FORM
  // ==========================================

  function clearAiFieldHighlights() {
    [foodNameInput, categorySelect, descriptionInput].forEach((el) => {
      if (el) el.classList.remove("ai-filled");
    });
    if (foodNameAiBadge) foodNameAiBadge.hidden = true;
    if (categoryAiBadge) categoryAiBadge.hidden = true;
    if (descriptionAiBadge) descriptionAiBadge.hidden = true;
    if (aiAppliedBanner) aiAppliedBanner.hidden = true;
  }

  function applyResultsToForm() {
    if (!currentResult || !currentResult.is_food_recognizable) return;

    // Transfer ONLY the three AI-suggestible fields; never overwrite manual fields
    foodNameInput.value = currentResult.suggested_name || currentResult.name || "";
    descriptionInput.value = currentResult.suggested_description || "";

    const targetCategory = currentResult.overall_category || currentResult.category || "Other";
    const matchingOption = Array.from(categorySelect.options).find(
      (opt) => opt.value.toLowerCase() === targetCategory.toLowerCase()
    );
    categorySelect.value = matchingOption ? matchingOption.value : "Other";

    [foodNameInput, categorySelect, descriptionInput].forEach((el) => {
      el.classList.add("ai-filled");
    });
    if (foodNameAiBadge) foodNameAiBadge.hidden = false;
    if (categoryAiBadge) categoryAiBadge.hidden = false;
    if (descriptionAiBadge) descriptionAiBadge.hidden = false;
    if (aiAppliedBanner) aiAppliedBanner.hidden = false;

    // Store lightweight metadata to attach when the donor submits the existing form
    pendingAppliedMetadata = {
      imageRef: selectedThumbnail || "",
      originalFilename: selectedFile ? selectedFile.name : "captured-food.jpg",
      recognizedItems: (currentResult.food_items || []).map((item) => ({
        name: item.name,
        category: item.category,
        confidence: item.confidence,
        description: item.description,
      })),
      overallCategory: currentResult.overall_category || "Other",
      suggestedDescription: currentResult.suggested_description || "",
      visualObservations: Array.isArray(currentResult.visual_observations)
        ? currentResult.visual_observations.slice(0, 10)
        : [],
      requiresManualInspection: Boolean(currentResult.requires_manual_inspection),
      analyzedAt: currentResult.analyzed_at || new Date().toISOString(),
    };

    if (donationFormCard) {
      donationFormCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (quantityInput) {
      setTimeout(() => quantityInput.focus({ preventScroll: true }), 400);
    }
  }

  // Remove "AI-suggested" highlight individually when donor edits a field
  [
    [foodNameInput, foodNameAiBadge],
    [categorySelect, categoryAiBadge],
    [descriptionInput, descriptionAiBadge],
  ].forEach(([el, badge]) => {
    if (!el) return;
    el.addEventListener("input", () => {
      el.classList.remove("ai-filled");
      if (badge) badge.hidden = true;
    });
  });

  // ==========================================
  // CAMERA CAPTURE (MOBILE INPUT + DESKTOP WEBCAM)
  // ==========================================

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    cameraVideo.srcObject = null;
  }

  function closeCameraModal() {
    stopCameraStream();
    cameraModal.hidden = true;
    cameraError.hidden = true;
    cameraError.textContent = "";
  }

  async function openCameraCapture() {
    clearError();
    const isTouchOrMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (isTouchOrMobile || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cameraInput.click();
      return;
    }

    cameraModal.hidden = false;
    cameraError.hidden = true;
    snapPhotoBtn.disabled = true;

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      cameraVideo.srcObject = cameraStream;
      snapPhotoBtn.disabled = false;
    } catch {
      cameraModal.hidden = true;
      showError(
        "Camera unavailable",
        "Could not access your camera. Please allow camera permissions or browse for an image file instead."
      );
      cameraInput.click();
    }
  }

  function snapPhotoFromWebcam() {
    if (!cameraVideo.videoWidth || !cameraVideo.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = cameraVideo.videoWidth;
    canvas.height = cameraVideo.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        closeCameraModal();
        if (!blob) {
          showError("Capture failed", "Could not capture a photo. Please try again or upload a file.");
          return;
        }
        const file = new File([blob], `food-photo-${Date.now()}.jpg`, { type: "image/jpeg" });
        handleSelectedFile(file);
      },
      "image/jpeg",
      0.9
    );
  }

  // ==========================================
  // EVENT BINDINGS
  // ==========================================

  browsePhotoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  capturePhotoBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openCameraCapture();
  });

  dropzone.addEventListener("click", () => {
    fileInput.click();
  });

  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove("drag-over");
    });
  });

  dropzone.addEventListener("drop", (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleSelectedFile(files[0]);
    }
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) {
      handleSelectedFile(fileInput.files[0]);
    }
  });

  cameraInput.addEventListener("change", () => {
    if (cameraInput.files && cameraInput.files[0]) {
      handleSelectedFile(cameraInput.files[0]);
    }
  });

  replacePhotoBtn.addEventListener("click", () => {
    fileInput.click();
  });

  removePhotoBtn.addEventListener("click", () => {
    resetScanner(true);
  });

  analyseFoodBtn.addEventListener("click", analyseSelectedImage);
  cancelAnalysisBtn.addEventListener("click", () => {
    cancelOngoingRequest();
  });

  useAiResultsBtn.addEventListener("click", applyResultsToForm);
  analyseAnotherBtn.addEventListener("click", () => {
    resetScanner(true);
  });

  dismissErrorBtn.addEventListener("click", clearError);
  if (clearAiBannerBtn) {
    clearAiBannerBtn.addEventListener("click", () => {
      aiAppliedBanner.hidden = true;
    });
  }

  snapPhotoBtn.addEventListener("click", snapPhotoFromWebcam);
  closeCameraBtn.addEventListener("click", closeCameraModal);
  cancelCameraBtn.addEventListener("click", closeCameraModal);
  cameraModal.addEventListener("click", (e) => {
    if (e.target === cameraModal) closeCameraModal();
  });

  // Expose tiny interface for script.js to attach/clear AI metadata during existing form submission
  window.foodRescueScanner = {
    getPendingMetadata: () => pendingAppliedMetadata,
    clearAfterSubmit: () => {
      pendingAppliedMetadata = null;
      clearAiFieldHighlights();
      resetScanner(false);
    },
  };
})();
