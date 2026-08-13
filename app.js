const SETTINGS_KEY = "diabetes-calculator-settings-v1";
const DEFAULT_SETTINGS = { showInsulin3: false, showWeekly: true, showLibre: false, showDexcom: false, libreReplacementDays: 14, dexcomReplacementDays: 10, reservePens: 0, smbgStripsPerBox: 30, smbgLancetsPerBox: 30 };

const daysControl = document.querySelector('[data-choice="days"]');
const daysSection = document.querySelector(".days-section");
const insulinCards = [...document.querySelectorAll("[data-insulin]")];
const weeklyCard = document.querySelector("[data-weekly-insulin]");
const insulinResultBar = document.querySelector("#insulin-result-bar");
const glucoseResultBar = document.querySelector("#glucose-result-bar");
const calculatorView = document.querySelector("#calculator-view");
const glucoseView = document.querySelector("#glucose-view");
const energyView = document.querySelector("#energy-view");
const toolTabs = document.querySelector("#tool-tabs");
const settingsView = document.querySelector("#settings-view");
const readmeView = document.querySelector("#readme-view");
const categorySelector = document.querySelector(".category-selector");
let settings = loadSettings();
let activeTool = "insulin";
let activeCategory = "prescription";

const CATEGORY_VIEWS = {
  prescription: { label: "処方計算" },
  energy: { label: "指示エネルギー計算", view: energyView }
};

const TOOL_VIEWS = {
  insulin: { view: calculatorView },
  glucose: { view: glucoseView }
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    return {
      showInsulin3: typeof saved?.showInsulin3 === "boolean" ? saved.showInsulin3 : DEFAULT_SETTINGS.showInsulin3,
      showWeekly: typeof saved?.showWeekly === "boolean" ? saved.showWeekly : DEFAULT_SETTINGS.showWeekly,
      showLibre: typeof saved?.showLibre === "boolean" ? saved.showLibre : DEFAULT_SETTINGS.showLibre,
      showDexcom: typeof saved?.showDexcom === "boolean" ? saved.showDexcom : DEFAULT_SETTINGS.showDexcom,
      libreReplacementDays: positiveIntegerOrDefault(saved?.libreReplacementDays, DEFAULT_SETTINGS.libreReplacementDays),
      dexcomReplacementDays: positiveIntegerOrDefault(saved?.dexcomReplacementDays, DEFAULT_SETTINGS.dexcomReplacementDays),
      reservePens: Number.isSafeInteger(saved?.reservePens) && saved.reservePens >= 0 ? saved.reservePens : DEFAULT_SETTINGS.reservePens,
      smbgStripsPerBox: positiveIntegerOrDefault(saved?.smbgStripsPerBox, DEFAULT_SETTINGS.smbgStripsPerBox),
      smbgLancetsPerBox: positiveIntegerOrDefault(saved?.smbgLancetsPerBox, DEFAULT_SETTINGS.smbgLancetsPerBox)
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Storage may be unavailable. */ }
}

function positiveIntegerOrDefault(value, fallback = 30) {
  return Number.isSafeInteger(value) && value >= 1 ? value : fallback;
}

function selectedNumber(container) {
  return Number(container.querySelector(".selected").dataset.value);
}

function normalizedDose(input) {
  const value = Number(input.value);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function insulinValues(card) {
  const capacity = selectedNumber(card.querySelector('[data-choice="capacity"]'));
  return {
    doses: [...card.querySelectorAll("[data-dose]")].map(normalizedDose),
    capacity,
    prime: InsulinCalculator.standardPrimeForCapacity(capacity)
  };
}

function selectButton(group, value) {
  group.querySelectorAll("button").forEach((item) => {
    const selected = Number(item.dataset.value) === value;
    item.classList.toggle("selected", selected);
    item.setAttribute("aria-pressed", String(selected));
  });
}

function renderInsulinResult(resultId, detailId, result) {
  const finalPens = InsulinCalculator.addReserve(result.pens, settings.reservePens);
  document.querySelector(resultId).innerHTML = `${finalPens}<small>本</small>`;
  document.querySelector(detailId).textContent = `${result.exactPens.toFixed(1)}本分`;
}

function recalculate() {
  const days = selectedNumber(daysControl);
  const results = insulinCards.map((card) => InsulinCalculator.calculateInsulin(insulinValues(card), days));
  const weeklyResult = InsulinCalculator.calculateWeeklyInsulin({
    dose: normalizedDose(weeklyCard.querySelector("[data-weekly-dose]")),
    capacity: selectedNumber(weeklyCard.querySelector('[data-choice="weekly-capacity"]'))
  }, days);

  results.forEach((result, index) => renderInsulinResult(`#result-insulin-${index + 1}`, `#detail-insulin-${index + 1}`, result));
  renderInsulinResult("#result-weekly", "#detail-weekly", weeklyResult);

  const visibleDailyInjections = results.reduce((total, result, index) => {
    return total + (index < 2 || settings.showInsulin3 ? result.injectionsPerDay : 0);
  }, 0);
  const requiredNeedles = visibleDailyInjections * days + (settings.showWeekly ? weeklyResult.injections : 0);
  const packages = InsulinCalculator.calculateNeedlePackages(requiredNeedles);
  document.querySelector("#result-needles").textContent = `${packages.boxes}箱（${packages.bags}袋）`;
  document.querySelector("#result-needle-count").textContent = `${requiredNeedles}本`;

  const smbgResult = InsulinCalculator.calculateSmbg(
    selectedNumber(document.querySelector('[data-choice="smbg-frequency"]')),
    days,
    settings.smbgStripsPerBox,
    settings.smbgLancetsPerBox
  );
  document.querySelector("#result-smbg-strips").innerHTML = `${smbgResult.stripBoxes}<small>箱</small>`;
  document.querySelector("#result-smbg-lancets").innerHTML = `${smbgResult.lancetBoxes}<small>箱</small>`;
  document.querySelector("#result-smbg-required").textContent = `${smbgResult.requiredTests}回分`;
  document.querySelector("#result-smbg-lancet-count").textContent = `${smbgResult.requiredTests}本`;
  const libreSensors = InsulinCalculator.calculateLibreSensors(days, settings.libreReplacementDays);
  document.querySelector("#result-libre-sensors").innerHTML = `${libreSensors}<small>個</small>`;
  const dexcomSensors = InsulinCalculator.calculateDexcomSensors(days, settings.dexcomReplacementDays);
  document.querySelector("#result-dexcom-sensors").innerHTML = `${dexcomSensors}<small>個</small>`;
}

function applySettings() {
  const insulin3Card = insulinCards[2];
  insulin3Card.hidden = !settings.showInsulin3;
  weeklyCard.hidden = !settings.showWeekly;
  document.querySelector("#result-group-insulin-3").hidden = !settings.showInsulin3;
  document.querySelector("#result-group-weekly").hidden = !settings.showWeekly;
  document.querySelector("#setting-insulin-3").checked = settings.showInsulin3;
  document.querySelector("#setting-weekly").checked = settings.showWeekly;
  document.querySelector("#setting-libre").checked = settings.showLibre;
  document.querySelector("#setting-dexcom").checked = settings.showDexcom;
  document.querySelector("#setting-libre-days").value = String(settings.libreReplacementDays);
  document.querySelector("#setting-dexcom-days").value = String(settings.dexcomReplacementDays);
  document.querySelector("#libre-replacement-display").textContent = settings.libreReplacementDays;
  document.querySelector("#dexcom-replacement-display").textContent = settings.dexcomReplacementDays;
  document.querySelector('[data-glucose-tool="libre"]').hidden = !settings.showLibre;
  document.querySelector('[data-glucose-tool="dexcom"]').hidden = !settings.showDexcom;
  document.querySelector("#result-group-libre").hidden = !settings.showLibre;
  document.querySelector("#result-group-dexcom").hidden = !settings.showDexcom;
  document.querySelector("#setting-reserve").value = settings.reservePens > 0 ? String(settings.reservePens) : "";
  document.querySelector("#setting-smbg-strips").value = String(settings.smbgStripsPerBox);
  document.querySelector("#setting-smbg-lancets").value = String(settings.smbgLancetsPerBox);
  insulinResultBar.style.setProperty("--insulin-count", 2 + Number(settings.showInsulin3) + Number(settings.showWeekly));
  glucoseResultBar.style.setProperty("--glucose-count", 2 + Number(settings.showLibre) + Number(settings.showDexcom));
  recalculate();
}

function showTool(toolName) {
  if (!TOOL_VIEWS[toolName]) return;
  activeTool = toolName;
  Object.entries(TOOL_VIEWS).forEach(([name, tool]) => { tool.view.hidden = name !== toolName; });
  toolTabs.querySelectorAll("[data-tool-tab]").forEach((button) => {
    const selected = button.dataset.toolTab === toolName;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-selected", String(selected));
  });
  insulinResultBar.hidden = activeCategory !== "prescription" || toolName !== "insulin";
  glucoseResultBar.hidden = activeCategory !== "prescription" || toolName !== "glucose";
}

function showCategory(categoryName) {
  if (!CATEGORY_VIEWS[categoryName]) return;
  activeCategory = categoryName;
  const prescriptionSelected = categoryName === "prescription";
  toolTabs.hidden = !prescriptionSelected;
  daysSection.hidden = !prescriptionSelected;
  energyView.hidden = prescriptionSelected;
  document.querySelector("#category-label").textContent = CATEGORY_VIEWS[categoryName].label;
  document.querySelectorAll("[data-category]").forEach((button) => {
    const selected = button.dataset.category === categoryName;
    button.classList.toggle("selected", selected);
    if (selected) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  if (prescriptionSelected) showTool(activeTool);
  else {
    calculatorView.hidden = true;
    glucoseView.hidden = true;
    insulinResultBar.hidden = true;
    glucoseResultBar.hidden = true;
  }
}

const categoryButton = document.querySelector("#category-button");
const categoryMenu = document.querySelector("#category-menu");
categoryButton.addEventListener("click", () => {
  const shouldOpen = categoryMenu.hidden;
  const appMenu = document.querySelector("#app-menu");
  const appMenuButton = document.querySelector("#menu-button");
  appMenu.hidden = true;
  appMenuButton.setAttribute("aria-expanded", "false");
  categoryMenu.hidden = !shouldOpen;
  categoryButton.setAttribute("aria-expanded", String(!categoryMenu.hidden));
});
categoryMenu.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  categoryMenu.hidden = true;
  categoryButton.setAttribute("aria-expanded", "false");
  showCategory(button.dataset.category);
});

toolTabs.addEventListener("click", (event) => {
  const button = event.target.closest("[data-tool-tab]");
  if (button) showTool(button.dataset.toolTab);
});

document.querySelectorAll("[data-choice]").forEach((group) => {
  group.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    selectButton(group, Number(button.dataset.value));
    if (group.dataset.choice === "capacity") {
      group.closest("[data-insulin]").querySelector("[data-prime-display]").textContent = InsulinCalculator.standardPrimeForCapacity(Number(button.dataset.value));
    }
    recalculate();
  });
});

function setupNumericInput(input, onInput, onBlur = onInput) {
  let dismissOnClick = false;
  input.addEventListener("pointerdown", (event) => {
    if (document.activeElement === input) {
      dismissOnClick = true;
      event.preventDefault();
      input.blur();
      setTimeout(() => { dismissOnClick = false; }, 0);
    }
  });
  input.addEventListener("click", () => { if (!dismissOnClick) input.select(); });
  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "");
    onInput(input);
  });
  input.addEventListener("blur", () => onBlur(input));
}

function selectedEnergyValue(groupName) {
  return document.querySelector(`[data-energy-choice="${groupName}"] .selected`).dataset.value;
}

function selectEnergyButton(groupName, value) {
  document.querySelectorAll(`[data-energy-choice="${groupName}"] button`).forEach((button) => {
    const selected = button.dataset.value === String(value);
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function energyInputNumber(id) {
  const value = Number(document.querySelector(id).value);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function recalculateEnergy() {
  const pregnant = selectedEnergyValue("state") === "pregnancy";
  if (pregnant) selectEnergyButton("factor", "30");
  const factorChoice = selectedEnergyValue("factor");
  const customFactorRow = document.querySelector("#custom-factor-row");
  customFactorRow.hidden = pregnant || factorChoice !== "other";

  document.querySelectorAll('[data-energy-choice="factor"] button').forEach((button) => {
    button.disabled = pregnant && button.dataset.value !== "30";
  });

  const stageButtons = [...document.querySelectorAll('[data-energy-choice="stage"] button')];
  stageButtons.forEach((button) => { button.disabled = !pregnant; });
  if (pregnant && !stageButtons.some((button) => button.classList.contains("selected"))) {
    selectEnergyButton("stage", "50");
  } else if (!pregnant) {
    stageButtons.forEach((button) => {
      button.classList.remove("selected");
      button.setAttribute("aria-pressed", "false");
    });
  }

  const heightCm = energyInputNumber("#energy-height");
  const currentWeight = energyInputNumber("#energy-current-weight");
  const factor = pregnant ? 30 : factorChoice === "other" ? energyInputNumber("#energy-custom-factor") : Number(factorChoice);
  const additionalEnergy = pregnant ? Number(selectedEnergyValue("stage")) : 0;
  const targetWeight = InsulinCalculator.calculateTargetWeight(heightCm, Number(selectedEnergyValue("bmi")));
  const result = InsulinCalculator.calculateEnergy({
    heightCm,
    targetBmi: Number(selectedEnergyValue("bmi")),
    factor,
    additionalEnergy
  });

  document.querySelector("#energy-total").textContent = result ? result.roundedEnergy.toLocaleString("ja-JP") : "--";
  document.querySelector("#energy-standard-weight").textContent = targetWeight === null ? "--" : `${targetWeight.toFixed(1)} kg`;

  const bmi = InsulinCalculator.calculateBmi(heightCm, currentWeight);
  document.querySelector("#energy-current-bmi").textContent = bmi === null ? "--" : bmi.toFixed(1);

  const pregnancyDetail = document.querySelector("#energy-pregnancy-detail");
  pregnancyDetail.setAttribute("aria-hidden", String(!pregnant || !result));
  pregnancyDetail.textContent = result ? `基本 ${Math.round(result.baseEnergy).toLocaleString("ja-JP")} kcal ＋ 付加 ${additionalEnergy.toLocaleString("ja-JP")} kcal` : "";
  document.querySelector("#energy-pregnancy-note").setAttribute("aria-hidden", String(!pregnant));
}

document.querySelectorAll("[data-energy-choice]").forEach((group) => {
  group.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    selectEnergyButton(group.dataset.energyChoice, button.dataset.value);
    if (group.dataset.energyChoice === "state") selectEnergyButton("factor", "30");
    recalculateEnergy();
  });
});

const helpModal = document.querySelector("#energy-help-modal");
let helpReturnFocus = null;

function openEnergyHelp(helpName, trigger) {
  const panel = document.querySelector(`[data-help-panel="${helpName}"]`);
  if (!panel) return;
  helpReturnFocus = trigger;
  document.querySelectorAll("[data-help-panel]").forEach((item) => { item.hidden = item !== panel; });
  document.querySelector("#help-modal-title").textContent = panel.dataset.title;
  helpModal.hidden = false;
  helpModal.querySelector(".help-close").focus();
}

function closeEnergyHelp() {
  if (helpModal.hidden) return;
  helpModal.hidden = true;
  if (helpReturnFocus) helpReturnFocus.focus();
}

document.querySelectorAll("[data-help]").forEach((button) => {
  button.addEventListener("click", () => openEnergyHelp(button.dataset.help, button));
});
document.querySelectorAll("[data-close-help]").forEach((button) => {
  button.addEventListener("click", closeEnergyHelp);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeEnergyHelp();
});

function setupEnergyInput(input, integerOnly = false) {
  input.addEventListener("click", () => input.select());
  input.addEventListener("input", () => {
    input.value = integerOnly
      ? input.value.replace(/\D/g, "")
      : input.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
    recalculateEnergy();
  });
}

setupEnergyInput(document.querySelector("#energy-height"));
setupEnergyInput(document.querySelector("#energy-current-weight"));
setupEnergyInput(document.querySelector("#energy-custom-factor"), true);

function resetEnergyInputs() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  selectEnergyButton("state", "normal");
  selectEnergyButton("bmi", "22");
  selectEnergyButton("factor", "30");
  selectEnergyButton("stage", "50");
  document.querySelector("#energy-height").value = "";
  document.querySelector("#energy-current-weight").value = "";
  document.querySelector("#energy-custom-factor").value = "";
  recalculateEnergy();
}

document.querySelector("#reset-energy-button").addEventListener("click", resetEnergyInputs);

document.querySelectorAll("[data-dose], [data-weekly-dose]").forEach((input) => {
  setupNumericInput(input, recalculate);
});

document.querySelector("#setting-insulin-3").addEventListener("change", (event) => {
  settings.showInsulin3 = event.target.checked;
  saveSettings();
  applySettings();
});

document.querySelector("#setting-weekly").addEventListener("change", (event) => {
  settings.showWeekly = event.target.checked;
  saveSettings();
  applySettings();
});

const glucoseToolSettings = [
  { input: document.querySelector("#setting-libre"), key: "showLibre" },
  { input: document.querySelector("#setting-dexcom"), key: "showDexcom" }
];
glucoseToolSettings.forEach(({ input, key }) => {
  input.addEventListener("change", (event) => {
    settings[key] = event.target.checked;
    saveSettings();
    applySettings();
  });
});

const cgmReplacementInputs = [
  { element: document.querySelector("#setting-libre-days"), key: "libreReplacementDays", fallback: 14 },
  { element: document.querySelector("#setting-dexcom-days"), key: "dexcomReplacementDays", fallback: 10 }
];
cgmReplacementInputs.forEach(({ element, key, fallback }) => {
  setupNumericInput(element, (input) => {
    const value = Number(input.value);
    if (Number.isSafeInteger(value) && value >= 1) {
      settings[key] = value;
      saveSettings();
      applySettings();
    }
  }, (input) => {
    settings[key] = positiveIntegerOrDefault(Number(input.value), fallback);
    input.value = String(settings[key]);
    saveSettings();
    applySettings();
  });
});

const reserveInput = document.querySelector("#setting-reserve");
setupNumericInput(reserveInput, (input) => {
  const value = input.value === "" ? 0 : Number(input.value);
  settings.reservePens = Number.isSafeInteger(value) && value >= 0 ? value : 0;
  saveSettings();
  recalculate();
}, (input) => {
  input.value = settings.reservePens > 0 ? String(settings.reservePens) : "";
});

const smbgPackageInputs = [
  { element: document.querySelector("#setting-smbg-strips"), key: "smbgStripsPerBox" },
  { element: document.querySelector("#setting-smbg-lancets"), key: "smbgLancetsPerBox" }
];
smbgPackageInputs.forEach(({ element, key }) => {
  setupNumericInput(element, () => {}, (input) => {
    settings[key] = positiveIntegerOrDefault(Number(input.value));
    input.value = String(settings[key]);
  });
});

const menu = document.querySelector("#app-menu");
const menuButton = document.querySelector("#menu-button");
menuButton.addEventListener("click", () => {
  const shouldOpen = menu.hidden;
  categoryMenu.hidden = true;
  categoryButton.setAttribute("aria-expanded", "false");
  menu.hidden = !shouldOpen;
  menuButton.setAttribute("aria-expanded", String(!menu.hidden));
});

document.addEventListener("click", (event) => {
  if (!menu.hidden && !menu.contains(event.target) && !menuButton.contains(event.target)) {
    menu.hidden = true;
    menuButton.setAttribute("aria-expanded", "false");
  }
  if (!categoryMenu.hidden && !categoryMenu.contains(event.target) && !categoryButton.contains(event.target)) {
    categoryMenu.hidden = true;
    categoryButton.setAttribute("aria-expanded", "false");
  }
});

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function renderInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/&lt;(https?:\/\/[^&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let paragraph = [];
  let listOpen = false;
  let codeOpen = false;
  let codeLines = [];
  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (listOpen) output.push("</ul>");
    listOpen = false;
  };
  lines.forEach((line) => {
    if (line.startsWith("```")) {
      flushParagraph(); closeList();
      if (codeOpen) { output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`); codeLines = []; }
      codeOpen = !codeOpen;
      return;
    }
    if (codeOpen) { codeLines.push(line); return; }
    const heading = line.match(/^(#{1,2})\s+(.+)$/);
    if (heading) {
      flushParagraph(); closeList();
      const level = heading[1].length;
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      return;
    }
    const item = line.match(/^[-*]\s+(.+)$/);
    if (item) {
      flushParagraph();
      if (!listOpen) { output.push("<ul>"); listOpen = true; }
      output.push(`<li>${renderInlineMarkdown(item[1])}</li>`);
      return;
    }
    if (!line.trim()) { flushParagraph(); closeList(); return; }
    paragraph.push(line.trim());
  });
  if (codeOpen) output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  flushParagraph(); closeList();
  return output.join("");
}

function extractMarkdownSection(markdown, sectionTitle) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const startIndex = lines.findIndex((line) => line.trim() === `## ${sectionTitle}`);
  if (startIndex < 0) return "";
  const sectionLines = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    if (/^#{1,2}\s+/.test(lines[index])) break;
    sectionLines.push(lines[index]);
  }
  return sectionLines.join("\n").trim();
}

let readmeLoaded = false;
async function openReadme() {
  menu.hidden = true;
  menuButton.setAttribute("aria-expanded", "false");
  calculatorView.hidden = true;
  glucoseView.hidden = true;
  energyView.hidden = true;
  settingsView.hidden = true;
  toolTabs.hidden = true;
  daysSection.hidden = true;
  categorySelector.hidden = true;
  insulinResultBar.hidden = true;
  glucoseResultBar.hidden = true;
  readmeView.hidden = false;
  if (readmeLoaded) return;
  try {
    const response = await fetch("./README.md");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const notice = extractMarkdownSection(await response.text(), "使用上の注意");
    if (!notice) throw new Error("Section not found");
    document.querySelector("#readme-content").innerHTML = renderMarkdown(notice);
    readmeLoaded = true;
  } catch {
    document.querySelector("#readme-content").innerHTML = "<p>使用上の注意を読み込めませんでした。</p>";
  }
}

document.querySelector("#open-readme").addEventListener("click", openReadme);
document.querySelector("#close-readme").addEventListener("click", () => {
  readmeView.hidden = true;
  categorySelector.hidden = false;
  showCategory(activeCategory);
});

document.querySelector("#open-settings").addEventListener("click", () => {
  menu.hidden = true;
  menuButton.setAttribute("aria-expanded", "false");
  calculatorView.hidden = true;
  glucoseView.hidden = true;
  energyView.hidden = true;
  readmeView.hidden = true;
  categorySelector.hidden = true;
  toolTabs.hidden = true;
  daysSection.hidden = true;
  insulinResultBar.hidden = true;
  glucoseResultBar.hidden = true;
  settingsView.hidden = false;
});

document.querySelector("#close-settings").addEventListener("click", () => {
  settings.showInsulin3 = document.querySelector("#setting-insulin-3").checked;
  settings.showWeekly = document.querySelector("#setting-weekly").checked;
  settings.showLibre = document.querySelector("#setting-libre").checked;
  settings.showDexcom = document.querySelector("#setting-dexcom").checked;
  settings.libreReplacementDays = positiveIntegerOrDefault(Number(document.querySelector("#setting-libre-days").value), 14);
  settings.dexcomReplacementDays = positiveIntegerOrDefault(Number(document.querySelector("#setting-dexcom-days").value), 10);
  const reserveValue = Number(document.querySelector("#setting-reserve").value);
  settings.reservePens = Number.isSafeInteger(reserveValue) && reserveValue >= 0 ? reserveValue : 0;
  settings.smbgStripsPerBox = positiveIntegerOrDefault(Number(document.querySelector("#setting-smbg-strips").value));
  settings.smbgLancetsPerBox = positiveIntegerOrDefault(Number(document.querySelector("#setting-smbg-lancets").value));
  saveSettings();
  settingsView.hidden = true;
  categorySelector.hidden = false;
  applySettings();
  showCategory(activeCategory);
});

function resetPatientInputs() {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  selectButton(daysControl, InsulinCalculator.PATIENT_DEFAULTS.days);
  insulinCards.forEach((card) => {
    selectButton(card.querySelector('[data-choice="capacity"]'), InsulinCalculator.PATIENT_DEFAULTS.insulinCapacity);
    card.querySelector("[data-prime-display]").textContent = InsulinCalculator.PATIENT_DEFAULTS.insulinPrime;
    card.querySelectorAll("[data-dose]").forEach((input) => { input.value = ""; });
  });
  selectButton(weeklyCard.querySelector('[data-choice="weekly-capacity"]'), InsulinCalculator.PATIENT_DEFAULTS.weeklyCapacity);
  weeklyCard.querySelector("[data-weekly-dose]").value = "";
  selectButton(document.querySelector('[data-choice="smbg-frequency"]'), InsulinCalculator.PATIENT_DEFAULTS.smbgFrequency);
  recalculate();
}

document.querySelector("#reset-button").addEventListener("click", resetPatientInputs);
document.querySelector("#reset-glucose-button").addEventListener("click", resetPatientInputs);

applySettings();
recalculateEnergy();
showCategory(activeCategory);

if ("serviceWorker" in navigator) {
  const hadServiceWorkerController = Boolean(navigator.serviceWorker.controller);
  let reloadingForServiceWorkerUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadServiceWorkerController || reloadingForServiceWorkerUpdate) return;
    reloadingForServiceWorkerUpdate = true;
    window.location.reload();
  });

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./service-worker.js", {
        scope: "./",
        updateViaCache: "none"
      });
      await registration.update();
    }
    catch (error) { console.error("Service Workerの登録に失敗しました。", error); }
  });
}
