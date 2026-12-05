// content removal request form controller backed by google forms
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("removal-form");
  if (!form) return;

  const ENDPOINT =
    "https://docs.google.com/forms/d/e/1FAIpQLScpWFMrasNlf2DCCtpYa3IDqkR8A1I6vgvb2iF9Kx-obeoNrw/formResponse";

  const ENTRY = {
    target: "entry.2075912869",
    details: "entry.593028653",
  };

  const TOTAL_QUESTIONS = 2;

  // dom refs
  const steps = Array.from(form.querySelectorAll(".join-step"));
  const progressBar = document.getElementById("removal-progress-bar");
  const progressFill = document.getElementById("removal-progress-fill");
  const footerNav = document.getElementById("removal-footer-nav");
  const prevBtn = document.getElementById("removal-prev-btn");
  const nextBtn = document.getElementById("removal-next-btn");
  const startBtn = document.getElementById("removal-start-btn");
  const submitBtn = document.getElementById("removal-submit-btn");
  const announcer = document.getElementById("removal-announcer");

  // form inputs
  const targetInput = document.getElementById("removal-target");
  const detailsTextarea = document.getElementById("removal-details");
  const honeypotInput = document.getElementById("removal-website");

  // per-step ok/submit buttons and error pills
  const q1Ok = document.getElementById("q1-ok");
  const q1Error = document.getElementById("q1-error");
  const q2Error = document.getElementById("q2-error");
  const q2ErrorText = document.getElementById("q2-error-text");

  let currentStep = 0;
  let isSubmitting = false;
  let lastStepChangeAt = 0;

  // detect coarse/touch pointers so step transitions don't force mobile keyboards open
  const isTouchDevice = () =>
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    navigator.maxTouchPoints > 0;

  // keep stage height synced with the visual viewport when mobile keyboards open
  function syncVisualViewport() {
    if (!window.visualViewport) return;
    document.documentElement.style.setProperty("--vvh", `${window.visualViewport.height}px`);
  }

  if (window.visualViewport) {
    syncVisualViewport();
    window.visualViewport.addEventListener("resize", () => {
      syncVisualViewport();
      const active = document.activeElement;
      if (active && (active.tagName === "TEXTAREA" || active.tagName === "INPUT")) {
        active.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    });
  }

  // push polite status updates to live region
  let announceTimer = null;
  function announce(message) {
    if (!announcer) return;
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announceTimer = setTimeout(() => {
      announcer.textContent = message;
    }, 100);
  }

  // swap ok/submit button with error pill and keep aria-invalid in sync
  function setStepError(input, errorEl, actionBtn, show, customText) {
    if (customText && errorEl) {
      const span = errorEl.querySelector("span");
      if (span) span.textContent = customText;
    }
    if (errorEl) errorEl.hidden = !show;
    if (actionBtn) actionBtn.hidden = show;

    if (!input) return;
    input.setAttribute("aria-invalid", show ? "true" : "false");
    const errorId = input.dataset.error || (errorEl && errorEl.id);
    if (!errorId) return;

    const ids = (input.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (show) ids.push(errorId);
    if (ids.length) input.setAttribute("aria-describedby", ids.join(" "));
    else input.removeAttribute("aria-describedby");
  }

  // validate current step before advancing
  function validateStep(stepIndex) {
    if (stepIndex === 1) {
      const valid = targetInput.value.trim().length > 0;
      setStepError(targetInput, q1Error, q1Ok, !valid);
      if (!valid) {
        targetInput.focus();
        announce("Please specify the content to be removed");
      }
      return valid;
    }

    if (stepIndex === 2) {
      const valid = detailsTextarea.value.trim().length > 0;
      if (!valid) {
        q2ErrorText.textContent = "Please provide the relevant details";
        setStepError(detailsTextarea, q2Error, submitBtn, true);
        detailsTextarea.focus();
        announce("Please provide the relevant details");
        return false;
      }
      setStepError(detailsTextarea, q2Error, submitBtn, false);
      return true;
    }

    return true;
  }

  // sync progress bar and stepper disabled states
  function updateChrome(stepIndex) {
    let percent = 0;
    if (stepIndex === 0) percent = 0;
    else if (stepIndex >= 1 && stepIndex <= TOTAL_QUESTIONS) {
      percent = Math.round(((stepIndex - 0.5) / TOTAL_QUESTIONS) * 100);
    } else if (stepIndex > TOTAL_QUESTIONS) {
      percent = 100;
    }

    if (progressFill) progressFill.style.width = `${percent}%`;
    if (progressBar) progressBar.setAttribute("aria-valuenow", String(percent));

    const isQuestion = stepIndex >= 1 && stepIndex <= TOTAL_QUESTIONS;
    if (footerNav) footerNav.hidden = !isQuestion;
    if (prevBtn) prevBtn.disabled = stepIndex <= 1;
    if (nextBtn) nextBtn.disabled = stepIndex >= TOTAL_QUESTIONS;
  }

  // switch active step, lock inactive ones with inert, and move focus
  function goToStep(targetIndex, { skipFocus = false } = {}) {
    if (targetIndex < 0 || targetIndex >= steps.length) return;
    const direction = targetIndex >= currentStep ? "forward" : "backward";

    steps.forEach((stepEl, idx) => {
      const isTarget = idx === targetIndex;
      stepEl.hidden = !isTarget;
      stepEl.inert = !isTarget;
      stepEl.classList.remove("is-active", "is-entering-forward", "is-entering-backward");
      if (isTarget) {
        stepEl.classList.add(
          "is-active",
          direction === "forward" ? "is-entering-forward" : "is-entering-backward"
        );
      }
    });

    currentStep = targetIndex;
    lastStepChangeAt = performance.now();
    updateChrome(currentStep);

    if (!skipFocus) {
      if (isTouchDevice()) {
        // dismiss any active soft keyboard; user taps the field when ready to type
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      } else {
        requestAnimationFrame(() => {
          if (targetIndex === 1) {
            targetInput.focus({ preventScroll: true });
          } else if (targetIndex === 2) {
            detailsTextarea.focus({ preventScroll: true });
          } else if (targetIndex === 3) {
            const heading = document.getElementById("success-heading");
            if (heading) {
              heading.setAttribute("tabindex", "-1");
              heading.focus({ preventScroll: true });
            }
          }
        });
      }
    }
  }

  function nextStep() {
    if (currentStep === 0) {
      goToStep(1);
      return;
    }
    if (currentStep >= 1 && currentStep < TOTAL_QUESTIONS) {
      if (validateStep(currentStep)) {
        goToStep(currentStep + 1);
      }
    }
  }

  function prevStep() {
    if (currentStep > 1 && currentStep <= TOTAL_QUESTIONS) {
      goToStep(currentStep - 1);
    }
  }

  // post url-encoded entry fields to google forms (no-cors returns opaque response)
  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    // implicit enter submit on step 1 should advance instead of validating ahead
    if (currentStep < TOTAL_QUESTIONS) {
      if (performance.now() - lastStepChangeAt >= 180) {
        nextStep();
      }
      return;
    }

    // validate all required steps before posting
    for (let step = 1; step <= TOTAL_QUESTIONS; step += 1) {
      if (!validateStep(step)) {
        goToStep(step);
        return;
      }
    }

    // drop bot submissions silently if honeypot is populated
    if (honeypotInput && honeypotInput.value.trim() !== "") {
      showSuccess();
      return;
    }

    isSubmitting = true;
    setStepError(detailsTextarea, q2Error, submitBtn, false);
    submitBtn.disabled = true;
    const labelEl = submitBtn.querySelector(".join-submit-label");
    if (labelEl) labelEl.textContent = "Submitting...";

    const body = new URLSearchParams();
    body.append(ENTRY.target, targetInput.value.trim());
    body.append(ENTRY.details, detailsTextarea.value.trim());

    try {
      await fetch(ENDPOINT, {
        method: "POST",
        mode: "no-cors",
        body,
      });
      showSuccess();
    } catch (_) {
      q2ErrorText.textContent = "Could not submit right now. Please try again.";
      q2Error.hidden = false;
      announce("Could not submit right now. Please try again.");
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      if (labelEl) labelEl.textContent = "Submit";
    }
  }

  function showSuccess() {
    goToStep(3);
    announce("Your content removal request has been submitted.");
  }

  // event bindings
  startBtn?.addEventListener("click", () => goToStep(1));
  prevBtn?.addEventListener("click", prevStep);
  nextBtn?.addEventListener("click", nextStep);

  form.querySelectorAll('[data-action="next"]').forEach((btn) => {
    btn.addEventListener("click", nextStep);
  });

  // clear error state as soon as input becomes non-empty
  targetInput.addEventListener("input", () => {
    if (targetInput.value.trim()) {
      setStepError(targetInput, q1Error, q1Ok, false);
    }
  });

  detailsTextarea.addEventListener("input", () => {
    if (detailsTextarea.value.trim()) {
      setStepError(detailsTextarea, q2Error, submitBtn, false);
    }
  });

  // hide fixed steppers while mobile keyboard is active so they don't overlap ok/submit
  [targetInput, detailsTextarea].forEach((field) => {
    field.addEventListener("focus", () => {
      if (isTouchDevice()) document.body.classList.add("is-keyboard-open");
    });
    field.addEventListener("blur", () => {
      document.body.classList.remove("is-keyboard-open");
    });
  });

  // ensure focused textarea scrolls cleanly above mobile keyboards
  detailsTextarea.addEventListener("focus", () => {
    if (!isTouchDevice()) return;
    setTimeout(() => {
      detailsTextarea.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 180);
  });

  // ime-safe enter to advance on single-line input
  targetInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.isComposing || event.keyCode === 229) return;
      if (performance.now() - lastStepChangeAt < 180) return;
      nextStep();
    }
  });

  // ime-safe ctrl/cmd+enter to submit on long-form textarea (plain enter inserts newline)
  detailsTextarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.isComposing || event.keyCode === 229) return;
      if (performance.now() - lastStepChangeAt < 180) return;
      form.requestSubmit();
    }
  });

  // enter on welcome screen advances to step 1
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat || event.isComposing || event.keyCode === 229) return;
    if (performance.now() - lastStepChangeAt < 180) return;

    const target = event.target;
    const isTypingField =
      target &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

    if (event.key === "Enter" && !isTypingField && currentStep === 0) {
      event.preventDefault();
      goToStep(1);
    }
  });

  form.addEventListener("submit", handleSubmit);

  // init at welcome step
  goToStep(0, { skipFocus: true });
});
