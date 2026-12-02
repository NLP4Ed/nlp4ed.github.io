// resource suggestion form controller backed by google forms
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("suggest-form");
  if (!form) return;

  const ENDPOINT =
    "https://docs.google.com/forms/d/e/1FAIpQLSct2fJZluawHh55FDnDP_1eZk5Qf6nOSdTrj14yDeGLMDQoBA/formResponse";

  const ENTRY = {
    fullName: "entry.1380592777",
    contact: "entry.1044123509",
    isCreator: "entry.23996118",
    suggestion: "entry.359634091",
  };

  const TOTAL_QUESTIONS = 4;

  // dom refs
  const steps = Array.from(form.querySelectorAll(".join-step"));
  const progressBar = document.getElementById("suggest-progress-bar");
  const progressFill = document.getElementById("suggest-progress-fill");
  const footerNav = document.getElementById("suggest-footer-nav");
  const prevBtn = document.getElementById("suggest-prev-btn");
  const nextBtn = document.getElementById("suggest-next-btn");
  const startBtn = document.getElementById("suggest-start-btn");
  const submitBtn = document.getElementById("suggest-submit-btn");
  const announcer = document.getElementById("suggest-announcer");

  // form inputs
  const fullNameInput = document.getElementById("suggest-fullname");
  const contactInput = document.getElementById("suggest-contact");
  const creatorRadios = Array.from(
    form.querySelectorAll('input[name="entry.23996118"]')
  );
  const suggestionTextarea = document.getElementById("suggest-details");
  const honeypotInput = document.getElementById("suggest-website");

  // per-step ok buttons and error pills
  const q1Ok = document.getElementById("q1-ok");
  const q2Ok = document.getElementById("q2-ok");
  const q3Ok = document.getElementById("q3-ok");
  const q1Error = document.getElementById("q1-error");
  const q2Error = document.getElementById("q2-error");
  const q3Error = document.getElementById("q3-error");
  const q4Error = document.getElementById("q4-error");
  const q4ErrorText = document.getElementById("q4-error-text");
  const successNameEl = document.getElementById("suggest-success-name");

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
      const valid = fullNameInput.value.trim().length > 0;
      setStepError(fullNameInput, q1Error, q1Ok, !valid);
      if (!valid) {
        fullNameInput.focus();
        announce("Please fill in Full Name");
      }
      return valid;
    }

    if (stepIndex === 2) {
      const valid = contactInput.value.trim().length > 0;
      setStepError(contactInput, q2Error, q2Ok, !valid);
      if (!valid) {
        contactInput.focus();
        announce("Please fill in Contact Information");
      }
      return valid;
    }

    if (stepIndex === 3) {
      const selected = creatorRadios.find((r) => r.checked);
      if (!selected) {
        setStepError(null, q3Error, q3Ok, true);
        announce("Please make a selection");
        creatorRadios[0]?.focus();
        return false;
      }
      setStepError(null, q3Error, q3Ok, false);
      return true;
    }

    if (stepIndex === 4) {
      const valid = suggestionTextarea.value.trim().length > 0;
      if (!valid) {
        q4ErrorText.textContent = "Please fill in Your suggestion";
        setStepError(suggestionTextarea, q4Error, submitBtn, true);
        suggestionTextarea.focus();
        announce("Please fill in Your suggestion");
        return false;
      }
      setStepError(suggestionTextarea, q4Error, submitBtn, false);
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
            fullNameInput.focus({ preventScroll: true });
          } else if (targetIndex === 2) {
            contactInput.focus({ preventScroll: true });
          } else if (targetIndex === 3) {
            const selected = creatorRadios.find((r) => r.checked);
            (selected || creatorRadios[0])?.focus({ preventScroll: true });
          } else if (targetIndex === 4) {
            suggestionTextarea.focus({ preventScroll: true });
          } else if (targetIndex === 5) {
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

  // sync selected radio card state
  function syncCreatorUI() {
    let hasSelection = false;
    creatorRadios.forEach((radio) => {
      const card = radio.closest(".join-choice-card");
      if (card) card.classList.toggle("is-selected", radio.checked);
      if (radio.checked) hasSelection = true;
    });
    if (hasSelection) {
      setStepError(null, q3Error, q3Ok, false);
    }
  }

  // grow textarea height as lines wrap
  function autoResizeTextarea() {
    suggestionTextarea.style.height = "48px";
    const nextHeight = Math.max(48, suggestionTextarea.scrollHeight);
    suggestionTextarea.style.height = `${nextHeight}px`;
  }

  // post url-encoded entry fields to google forms (no-cors returns opaque response)
  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    // implicit enter submit on earlier steps should advance, not validate ahead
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
    setStepError(suggestionTextarea, q4Error, submitBtn, false);
    submitBtn.disabled = true;
    const labelEl = submitBtn.querySelector(".join-submit-label");
    if (labelEl) labelEl.textContent = "Submitting...";

    const selectedCreator = creatorRadios.find((r) => r.checked);
    const body = new URLSearchParams();
    body.append(ENTRY.fullName, fullNameInput.value.trim());
    body.append(ENTRY.contact, contactInput.value.trim());
    if (selectedCreator) {
      body.append(ENTRY.isCreator, selectedCreator.value);
    }
    body.append(ENTRY.suggestion, suggestionTextarea.value.trim());

    try {
      await fetch(ENDPOINT, {
        method: "POST",
        mode: "no-cors",
        body,
      });
      showSuccess();
    } catch (_) {
      q4ErrorText.textContent = "Could not submit right now. Please try again.";
      q4Error.hidden = false;
      announce("Could not submit right now. Please try again.");
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      if (labelEl) labelEl.textContent = "Submit";
    }
  }

  function showSuccess() {
    const firstName = fullNameInput.value.trim().split(/\s+/)[0] || "";
    if (successNameEl) {
      successNameEl.textContent = firstName ? `, ${firstName}` : "";
    }
    goToStep(5);
    announce("Your suggestion has been submitted. Thank you!");
  }

  // event bindings
  startBtn?.addEventListener("click", () => goToStep(1));
  prevBtn?.addEventListener("click", prevStep);
  nextBtn?.addEventListener("click", nextStep);

  form.querySelectorAll('[data-action="next"]').forEach((btn) => {
    btn.addEventListener("click", nextStep);
  });

  // clear error state as soon as input becomes non-empty
  fullNameInput.addEventListener("input", () => {
    if (fullNameInput.value.trim()) {
      setStepError(fullNameInput, q1Error, q1Ok, false);
    }
  });

  contactInput.addEventListener("input", () => {
    if (contactInput.value.trim()) {
      setStepError(contactInput, q2Error, q2Ok, false);
    }
  });

  creatorRadios.forEach((radio) => {
    radio.addEventListener("change", syncCreatorUI);
  });

  suggestionTextarea.addEventListener("input", () => {
    autoResizeTextarea();
    if (suggestionTextarea.value.trim()) {
      setStepError(suggestionTextarea, q4Error, submitBtn, false);
    }
  });

  // hide fixed steppers while mobile keyboard is active so they don't overlap ok/submit
  [fullNameInput, contactInput, suggestionTextarea].forEach((field) => {
    field.addEventListener("focus", () => {
      if (isTouchDevice()) document.body.classList.add("is-keyboard-open");
    });
    field.addEventListener("blur", () => {
      document.body.classList.remove("is-keyboard-open");
    });
  });

  // ensure focused textarea scrolls cleanly above mobile keyboards
  suggestionTextarea.addEventListener("focus", () => {
    if (!isTouchDevice()) return;
    setTimeout(() => {
      suggestionTextarea.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 180);
  });

  // ime-safe enter to advance on single-line inputs
  [fullNameInput, contactInput].forEach((input) => {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat || event.isComposing || event.keyCode === 229) return;
        if (performance.now() - lastStepChangeAt < 180) return;
        nextStep();
      }
    });
  });

  // ime-safe enter to submit on textarea (shift+enter inserts newline)
  suggestionTextarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.isComposing || event.keyCode === 229) return;
      if (performance.now() - lastStepChangeAt < 180) return;
      form.requestSubmit();
    }
  });

  // keyboard shortcuts for welcome and yes/no step
  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat || event.isComposing || event.keyCode === 229) return;
    if (performance.now() - lastStepChangeAt < 180) return;

    const target = event.target;
    const isTypingField =
      target &&
      ((target.tagName === "INPUT" &&
        target.type !== "checkbox" &&
        target.type !== "radio") ||
        target.tagName === "TEXTAREA");

    if (event.key === "Enter" && !isTypingField) {
      if (currentStep === 0) {
        event.preventDefault();
        goToStep(1);
        return;
      }
      if (currentStep === 3) {
        event.preventDefault();
        nextStep();
        return;
      }
    }

    // y/n shortcuts select yes or no on step 3
    if (currentStep === 3 && !isTypingField && event.key.length === 1) {
      const upper = event.key.toUpperCase();
      if (upper === "Y" || upper === "N") {
        const card = form.querySelector(`.join-choice-card[data-key="${upper}"]`);
        const radio = card?.querySelector('input[type="radio"]');
        if (radio) {
          event.preventDefault();
          radio.checked = true;
          radio.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
  });

  form.addEventListener("submit", handleSubmit);

  // init at welcome step
  syncCreatorUI();
  goToStep(0, { skipFocus: true });
});
