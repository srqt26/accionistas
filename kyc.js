function createKycWizard() {
  const form = document.getElementById("kyc-form");
  const sections = [...form.querySelectorAll("[data-kyc-step]")];
  const inputs = [...form.querySelectorAll("[data-kyc-key]")];
  const get = key => form.querySelector(`[id="k-${key}"]`);
  const progress = document.getElementById("kyc-progress");
  const bar = document.getElementById("kyc-progress-bar");
  const next = document.getElementById("kyc-next");
  const back = document.getElementById("kyc-back");
  const save = document.getElementById("kyc-save");
  const legacyNote = document.getElementById("kyc-legacy-note");
  const dui = "DUI (NIT homologado)";
  const phonePattern = "\\+?[0-9][0-9 \\(\\)\\-]{6,30}[0-9]";
  const civilDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/El_Salvador", year: "numeric", month: "2-digit", day: "2-digit"
  });
  let step = 0;
  let legacy = false;

  function showStep(index, focus = false) {
    step = index;
    sections.forEach((section, i) => {
      section.hidden = legacy ? ![0, 1, 4].includes(i) : i !== index;
    });
    progress.hidden = bar.hidden = legacy;
    legacyNote.hidden = !legacy;
    progress.textContent = `Etapa ${index + 1} de ${sections.length}`;
    bar.value = index + 1;
    back.hidden = legacy || index === 0;
    next.hidden = legacy || index === sections.length - 1;
    save.hidden = !legacy && index !== sections.length - 1;
    if (focus && !legacy) sections[index].querySelector("h4").focus();
  }

  function condition(key, visible, required = false) {
    const input = get(key);
    input.closest("div").hidden = !visible;
    input.disabled = !visible;
    input.required = visible && required;
    if (!visible) input.value = "";
  }

  function sync() {
    const amount = Number(get("shares").value) * 1000;
    document.getElementById("kyc-total").textContent =
      `Inversión total: ${amount.toLocaleString("en-US", {style:"currency", currency:"USD"})}`;
    if (legacy) return;

    const identity = get("identity").value;
    const beneficiaryIdentity = get("beneficiaryIdentity").value;
    condition("nit", identity !== "" && identity !== dui);
    condition("otherRelationship", get("relationship").value === "Otro parentesco", true);
    condition("beneficiaryDoc", beneficiaryIdentity !== "" && beneficiaryIdentity !== "Sin documento", true);
    condition("company", true, ["Empleado/a", "Independiente", "Empresario/a"].includes(get("employment").value));

    for (const [key, isDui] of [["doc", identity === dui], ["beneficiaryDoc", beneficiaryIdentity === dui]]) {
      const input = get(key);
      if (isDui) {
        if (/^[0-9]{9}$/.test(input.value)) input.value = input.value.slice(0, 8) + "-" + input.value[8];
        input.pattern = "[0-9]{8}-[0-9]";
      } else {
        input.removeAttribute("pattern");
      }
    }
    const today = civilDate.format(new Date());
    get("birth").max = String(Number(today.slice(0, 4)) - 18) + today.slice(4);
    get("beneficiaryBirth").max = today;
    get("expiry").min = today;
    get("beneficiaryIdentity").setCustomValidity(
      beneficiaryIdentity === "Sin documento" && get("beneficiaryBirth").value &&
      get("beneficiaryBirth").value <= get("birth").max
        ? "Indica un documento para un beneficiario mayor de edad." : ""
    );
  }

  function check(section) {
    for (const input of section.querySelectorAll("input, select")) {
      if (input.disabled) continue;
      if (["text", "email", "tel"].includes(input.type)) input.value = input.value.trim();
      if (!input.reportValidity()) return false;
    }
    return true;
  }

  function load(request) {
    legacy = !!request && request.kycVersion !== 2;
    get("phone").labels[0].textContent = legacy ? "WhatsApp (solicitud anterior)" : "Teléfono personal";
    const data = request?.kyc;
    for (const input of inputs) {
      input.closest("div").hidden = legacy;
      input.disabled = legacy;
      if (input.type === "checkbox") input.checked = data?.[input.dataset.kycKey] === true;
      else input.value = data?.[input.dataset.kycKey] ?? "";
    }
    for (const input of form.querySelectorAll("[data-kyc-required]")) input.required = !legacy;
    for (const [key, max] of Object.entries({name:160, doc:40, email:254, phone:32, acc:48})) {
      get(key).maxLength = max;
    }
    for (const key of ["phone", "whatsapp", "beneficiaryPhone"]) {
      if (legacy) get(key).removeAttribute("pattern");
      else get(key).pattern = phonePattern;
    }
    if (legacy) get("doc").removeAttribute("pattern");
    sync();
    showStep(0);
  }

  function validateSubmission() {
    sync();
    if (!legacy && step < sections.length - 1) {
      advance();
      return false;
    }
    for (const [index, section] of sections.entries()) {
      if (legacy && section.hidden) continue;
      if (!legacy) showStep(index);
      if (!check(section)) return false;
    }
    return true;
  }

  function advance() {
    sync();
    if (check(sections[step])) showStep(step + 1, true);
  }

  form.addEventListener("input", sync);
  form.addEventListener("change", sync);
  next.addEventListener("click", advance);
  back.addEventListener("click", () => showStep(step - 1, true));
  load();
  return {
    load,
    validateSubmission,
    details() {
      if (legacy) return {};
      return {
        kycVersion: 2,
        kyc: Object.fromEntries(inputs.map(input => [
          input.dataset.kycKey,
          input.type === "checkbox" ? input.checked : input.value.trim()
        ]))
      };
    }
  };
}
