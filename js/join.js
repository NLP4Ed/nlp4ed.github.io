// join form controller backed by google forms
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("join-form");
  if (!form) return;

  const ENDPOINT =
    "https://docs.google.com/forms/d/e/1FAIpQLScu2uESxDQe7Fn1Zjr99BI6D62kpIkKspIYXyHVkbW103mKhg/formResponse";

  const ENTRY = {
    fullName: "entry.1380592777",
    contact: "entry.1061833073",
    roles: "entry.488567565",
    otherRole: "entry.488567565.other_option_response",
    comment: "entry.359634091",
  };

  const TOTAL_QUESTIONS = 4;

  // dom refs
  const steps = Array.from(form.querySelectorAll(".join-step"));
  const progressBar = document.getElementById("join-progress-bar");
  const progressFill = document.getElementById("join-progress-fill");
  const footerNav = document.getElementById("join-footer-nav");
  const prevBtn = document.getElementById("join-prev-btn");
  const nextBtn = document.getElementById("join-next-btn");
  const startBtn = document.getElementById("join-start-btn");
  const submitBtn = document.getElementById("join-submit-btn");
  const announcer = document.getElementById("join-announcer");

  // form inputs
  const fullNameInput = document.getElementById("join-fullname");
  const contactInput = document.getElementById("join-contact");
  const roleCheckboxes = Array.from(
    form.querySelectorAll('input[name="entry.488567565"]')
  );
  const otherCard = document.getElementById("join-other-card");
  const otherCheckbox = document.getElementById("join-role-other-checkbox");
  const otherLabel = document.getElementById("join-other-label");
  const otherEditor = document.getElementById("join-other-editor");
  const otherTextInput = document.getElementById("join-role-other-text");
  const otherConfirmBtn = document.getElementById("join-other-confirm-btn");
  const selectedCountEl = document.getElementById("join-selected-count");
  const commentTextarea = document.getElementById("join-comment");
  const honeypotInput = document.getElementById("join-website");

  // per-step ok buttons and error pills
  const q1Ok = document.getElementById("q1-ok");
  const q2Ok = document.getElementById("q2-ok");
  const q3Ok = document.getElementById("q3-ok");
  const q1Error = document.getElementById("q1-error");
  const q2Error = document.getElementById("q2-error");
  const q3Error = document.getElementById("q3-error");
  const q3ErrorText = document.getElementById("q3-error-text");
  const q4Error = document.getElementById("q4-error");
  const successNameEl = document.getElementById("join-success-name");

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

  // swap ok button with error pill and keep aria-invalid in sync
  function setStepError(input, errorEl, okBtn, show, customText) {
    if (customText && errorEl) {
      const span = errorEl.querySelector("span");
      if (span) span.textContent = customText;
    }
    if (errorEl) errorEl.hidden = !show;
    if (okBtn) okBtn.hidden = show;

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
      const checked = roleCheckboxes.filter((cb) => cb.checked);
      if (checked.length === 0) {
        q3ErrorText.textContent = "Please make a selection";
        setStepError(null, q3Error, q3Ok, true);
        announce("Please make a selection");
        roleCheckboxes[0]?.focus();
        return false;
      }

      if (otherCheckbox.checked && otherTextInput.value.trim().length === 0) {
        q3ErrorText.textContent = "Please type your role in Other or unselect it";
        setStepError(otherTextInput, q3Error, q3Ok, true);
        otherTextInput.focus();
        announce("Please type your role in Other or unselect it");
        return false;
      }

      setStepError(otherTextInput, q3Error, q3Ok, false);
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
            const firstChecked = roleCheckboxes.find((cb) => cb.checked);
            (firstChecked || roleCheckboxes[0])?.focus({ preventScroll: true });
          } else if (targetIndex === 4) {
            commentTextarea.focus({ preventScroll: true });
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

  // sync selected card styles, count badge, and inline other editor
  function syncRolesUI() {
    let count = 0;
    roleCheckboxes.forEach((cb) => {
      const card = cb.closest(".join-choice-card");
      if (card) card.classList.toggle("is-selected", cb.checked);
      if (cb.checked) count += 1;
    });

    if (selectedCountEl) {
      selectedCountEl.hidden = count === 0;
      selectedCountEl.textContent = `${count} selected`;
    }

    const otherActive = otherCheckbox.checked;
    if (otherLabel) otherLabel.hidden = otherActive;
    if (otherEditor) otherEditor.hidden = !otherActive;
    if (!otherActive) {
      otherTextInput.value = "";
    }

    if (count > 0 && (!otherActive || otherTextInput.value.trim().length > 0)) {
      setStepError(otherTextInput, q3Error, q3Ok, false);
    }
  }

  // toggle inline other editor; clicking q keycap while active unselects it
  otherCard?.addEventListener("click", (event) => {
    if (event.target === otherTextInput || event.target.closest("#join-other-confirm-btn")) {
      return;
    }
    if (!otherCheckbox.checked) {
      event.preventDefault();
      otherCheckbox.checked = true;
      syncRolesUI();
      requestAnimationFrame(() => otherTextInput.focus());
    } else if (event.target.closest(".join-keycap")) {
      event.preventDefault();
      otherCheckbox.checked = false;
      syncRolesUI();
    }
  });

  // confirm inline other input, or unselect if left empty
  otherConfirmBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (otherTextInput.value.trim().length === 0) {
      otherCheckbox.checked = false;
      syncRolesUI();
    } else {
      setStepError(otherTextInput, q3Error, q3Ok, false);
      q3Ok?.focus();
    }
  });

  // grow textarea height as lines wrap
  function autoResizeTextarea() {
    commentTextarea.style.height = "48px";
    const nextHeight = Math.max(48, commentTextarea.scrollHeight);
    commentTextarea.style.height = `${nextHeight}px`;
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

    // validate required steps before posting
    for (let step = 1; step <= 3; step += 1) {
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
    q4Error.hidden = true;
    submitBtn.disabled = true;
    const labelEl = submitBtn.querySelector(".join-submit-label");
    if (labelEl) labelEl.textContent = "Submitting...";

    const body = new URLSearchParams();
    body.append(ENTRY.fullName, fullNameInput.value.trim());
    body.append(ENTRY.contact, contactInput.value.trim());

    roleCheckboxes.forEach((cb) => {
      if (cb.checked) {
        body.append(ENTRY.roles, cb.value);
      }
    });

    if (otherCheckbox.checked && otherTextInput.value.trim()) {
      body.append(ENTRY.otherRole, otherTextInput.value.trim());
    }

    const commentVal = commentTextarea.value.trim();
    if (commentVal) {
      body.append(ENTRY.comment, commentVal);
    }

    try {
      await fetch(ENDPOINT, {
        method: "POST",
        mode: "no-cors",
        body,
      });
      showSuccess();
    } catch (_) {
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
    announce("Your application has been submitted. Thank you!");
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

  otherTextInput.addEventListener("input", () => {
    if (otherTextInput.value.trim()) {
      setStepError(otherTextInput, q3Error, q3Ok, false);
    }
  });

  roleCheckboxes.forEach((cb) => {
    cb.addEventListener("change", () => {
      syncRolesUI();
      if (cb === otherCheckbox && cb.checked) {
        requestAnimationFrame(() => otherTextInput.focus());
      }
    });
  });

  commentTextarea.addEventListener("input", autoResizeTextarea);

  // hide fixed steppers while mobile keyboard is active so they don't overlap ok/submit
  [fullNameInput, contactInput, otherTextInput, commentTextarea].forEach((field) => {
    field.addEventListener("focus", () => {
      if (isTouchDevice()) document.body.classList.add("is-keyboard-open");
    });
    field.addEventListener("blur", () => {
      document.body.classList.remove("is-keyboard-open");
    });
  });

  // ensure focused textarea scrolls cleanly above mobile keyboards
  commentTextarea.addEventListener("focus", () => {
    if (!isTouchDevice()) return;
    setTimeout(() => {
      commentTextarea.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 180);
  });

  // ime-safe enter to advance on single-line inputs
  [fullNameInput, contactInput, otherTextInput].forEach((input) => {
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
  commentTextarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat || event.isComposing || event.keyCode === 229) return;
      if (performance.now() - lastStepChangeAt < 180) return;
      form.requestSubmit();
    }
  });

  // keyboard shortcuts for welcome/roles steps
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

    // a-q shortcuts toggle role checkboxes when not typing
    if (currentStep === 3 && !isTypingField && event.key.length === 1) {
      const upper = event.key.toUpperCase();
      if (upper >= "A" && upper <= "Q") {
        const card = form.querySelector(`.join-choice-card[data-key="${upper}"]`);
        const checkbox = card?.querySelector('input[type="checkbox"]');
        if (checkbox) {
          event.preventDefault();
          checkbox.checked = !checkbox.checked;
          checkbox.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
  });

  form.addEventListener("submit", handleSubmit);

  // init at welcome step
  syncRolesUI();
  goToStep(0, { skipFocus: true });
});
