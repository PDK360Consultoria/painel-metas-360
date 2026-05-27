const STORE_KEY = "metas-cara-dashboard-v1";
const API_STATE_URL = window.location.protocol.startsWith("http") ? "/api/state" : null;

const monthNames = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const monthShort = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const currentYear = new Date().getFullYear();

const state = {
  clientName: "Cliente principal",
  goals: [],
  selectedYear: currentYear,
  pendingImport: [],
  isDemo: false,
};

const els = {
  clientName: document.querySelector("#clientName"),
  clearData: document.querySelector("#clearData"),
  yearFilter: document.querySelector("#yearFilter"),
  exportCsv: document.querySelector("#exportCsv"),
  heroTitle: document.querySelector("#heroTitle"),
  heroSubtitle: document.querySelector("#heroSubtitle"),
  annualTarget: document.querySelector("#annualTarget"),
  annualTargetHint: document.querySelector("#annualTargetHint"),
  annualActual: document.querySelector("#annualActual"),
  annualActualHint: document.querySelector("#annualActualHint"),
  annualGap: document.querySelector("#annualGap"),
  annualGapHint: document.querySelector("#annualGapHint"),
  bestMonth: document.querySelector("#bestMonth"),
  bestMonthHint: document.querySelector("#bestMonthHint"),
  monthlyChart: document.querySelector("#monthlyChart"),
  categoryChart: document.querySelector("#categoryChart"),
  dropZone: document.querySelector("#dropZone"),
  fileInput: document.querySelector("#fileInput"),
  importStatus: document.querySelector("#importStatus"),
  previewWrap: document.querySelector("#previewWrap"),
  previewRows: document.querySelector("#previewRows"),
  saveImport: document.querySelector("#saveImport"),
  downloadTemplate: document.querySelector("#downloadTemplate"),
  actualForm: document.querySelector("#actualForm"),
  actualMonth: document.querySelector("#actualMonth"),
  actualYear: document.querySelector("#actualYear"),
  actual1: document.querySelector("#actual1"),
  actual2: document.querySelector("#actual2"),
  actual3: document.querySelector("#actual3"),
  goalRows: document.querySelector("#goalRows"),
  syncStatus: document.querySelector("#syncStatus"),
};

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

function loadState() {
  const saved = localStorage.getItem(STORE_KEY);
  if (!saved) {
    seedInitialGoals();
    return;
  }

  try {
    const parsed = JSON.parse(saved);
    state.clientName = parsed.clientName || state.clientName;
    state.isDemo = Boolean(parsed.isDemo);
    state.goals = Array.isArray(parsed.goals) ? parsed.goals : [];
    state.selectedYear = parsed.selectedYear || getAvailableYears()[0] || currentYear;
    if (state.isDemo && !state.goals.length) seedInitialGoals();
  } catch {
    seedInitialGoals();
  }
}

async function loadServerState() {
  if (!API_STATE_URL) {
    setSyncStatus("Modo local: abra pelo servidor para sincronizar.", "offline");
    return;
  }

  try {
    const response = await fetch(API_STATE_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Servidor indisponível.");
    const serverState = await response.json();
    const serverHasGoals = Array.isArray(serverState.goals) && serverState.goals.length > 0;
    const localHasGoals = !state.isDemo && state.goals.length > 0;

    if (!serverHasGoals && localHasGoals) {
      await saveServerState();
      setSyncStatus("Dados locais enviados ao servidor.", "online");
      return;
    }

    applyPersistedState(serverState);
    setSyncStatus("Dados sincronizados com o servidor.", "online");
    renderAll();
  } catch {
    setSyncStatus("Sem conexão com o servidor. Usando cópia local.", "offline");
  }
}

function applyPersistedState(savedState) {
  state.clientName = savedState.clientName || state.clientName;
  state.goals = Array.isArray(savedState.goals) ? savedState.goals.map(normalizeGoalShape) : [];
  state.isDemo = false;
  state.selectedYear = savedState.selectedYear || getAvailableYears()[0] || currentYear;
  if (!state.goals.length) seedInitialGoals();
}

function seedInitialGoals() {
  state.isDemo = true;
  state.selectedYear = currentYear;
  state.goals = monthNames.slice(0, 6).map((_, index) => ({
    year: currentYear,
    month: index + 1,
    targets: [45000 + index * 3800, 26000 + index * 2200, 18000 + index * 1700],
    actuals: [Math.round((39000 + index * 3600) * (index < 5 ? 1 : 0)), 0, 0],
  }));
}

function persist() {
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({
      clientName: state.clientName,
      goals: state.isDemo ? [] : state.goals,
      selectedYear: state.selectedYear,
      isDemo: state.isDemo,
    }),
  );

  return saveServerState();
}

async function saveServerState() {
  if (!API_STATE_URL || state.isDemo) return;

  try {
    const response = await fetch(API_STATE_URL, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        clientName: state.clientName,
        goals: state.goals,
        selectedYear: state.selectedYear,
      }),
    });

    if (!response.ok) throw new Error("Falha ao salvar.");
    setSyncStatus("Dados salvos no servidor.", "online");
  } catch {
    setSyncStatus("Não foi possível salvar no servidor.", "offline");
  }
}

async function resetServerState() {
  if (!API_STATE_URL) return;

  try {
    const response = await fetch(API_STATE_URL, { method: "DELETE" });
    if (!response.ok) throw new Error("Falha ao limpar.");
    setSyncStatus("Dados limpos no servidor.", "online");
  } catch {
    setSyncStatus("Não foi possível limpar o servidor.", "offline");
  }
}

function setSyncStatus(message, status) {
  if (!els.syncStatus) return;
  els.syncStatus.textContent = message;
  els.syncStatus.classList.toggle("is-online", status === "online");
  els.syncStatus.classList.toggle("is-offline", status === "offline");
}

function money(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function percent(actual, target) {
  if (!target) return 0;
  return Math.round((actual / target) * 100);
}

function sum(values) {
  return values.reduce((total, value) => total + (Number(value) || 0), 0);
}

function normalizeGoalShape(goal) {
  return {
    ...goal,
    targets: [0, 1, 2].map((index) => Number(goal?.targets?.[index]) || 0),
    actuals: normalizeActuals(goal?.actuals),
  };
}

function normalizeActuals(actuals) {
  const values = Array.isArray(actuals) ? actuals.map((value) => Number(value) || 0) : [Number(actuals) || 0];
  return [sum(values), 0, 0];
}

function actualValue(goal) {
  return sum(goal?.actuals || []);
}

function targetValue(goal, index = 0) {
  return Number(goal?.targets?.[index]) || 0;
}

function annualTargetValue(goals, targetIndex) {
  return sum(goals.map((goal) => targetValue(goal, targetIndex)));
}

function reachedLevel(goal) {
  const actual = actualValue(goal);
  if (actual >= targetValue(goal, 2) && targetValue(goal, 2) > 0) return 3;
  if (actual >= targetValue(goal, 1) && targetValue(goal, 1) > 0) return 2;
  if (actual >= targetValue(goal, 0) && targetValue(goal, 0) > 0) return 1;
  return 0;
}

function reachedLabel(goal) {
  const level = reachedLevel(goal);
  return level ? `Meta ${level}` : "Abaixo da Meta 1";
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parseNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const raw = String(value ?? "")
    .replace(/[^\d,.-]/g, "")
    .trim();
  if (!raw) return 0;

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let normalized = raw;

  if (lastComma > -1 && lastDot > -1) {
    normalized = lastComma > lastDot ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "");
  } else if (lastComma > -1) {
    normalized = raw.replace(",", ".");
  }

  const number = Number(normalized);
  return Number.isFinite(number) ? number : 0;
}

function parseMonth(value) {
  if (typeof value === "number" && value >= 1 && value <= 12) return value;
  const text = normalizeText(value);
  if (/^\d{1,2}$/.test(text)) {
    const number = Number(text);
    return number >= 1 && number <= 12 ? number : null;
  }

  const aliases = [
    ["jan", "janeiro"],
    ["fev", "fevereiro"],
    ["mar", "marco", "março"],
    ["abr", "abril"],
    ["mai", "maio"],
    ["jun", "junho"],
    ["jul", "julho"],
    ["ago", "agosto"],
    ["set", "setembro"],
    ["out", "outubro"],
    ["nov", "novembro"],
    ["dez", "dezembro"],
  ];

  const index = aliases.findIndex((items) => items.some((item) => text.includes(item)));
  return index >= 0 ? index + 1 : null;
}

function parseYear(value) {
  const match = String(value ?? "").match(/20\d{2}|19\d{2}/);
  return match ? Number(match[0]) : currentYear;
}

function getAvailableYears() {
  const years = [...new Set(state.goals.map((goal) => goal.year))].sort((a, b) => b - a);
  return years.length ? years : [currentYear];
}

function goalsForYear() {
  return state.goals
    .filter((goal) => goal.year === Number(state.selectedYear))
    .sort((a, b) => a.month - b.month);
}

function getGoal(year, month) {
  return state.goals.find((goal) => goal.year === Number(year) && goal.month === Number(month));
}

function upsertGoal(nextGoal) {
  const normalizedGoal = normalizeGoalShape(nextGoal);
  const existing = getGoal(nextGoal.year, nextGoal.month);
  if (existing) {
    existing.targets = normalizedGoal.targets || existing.targets;
    existing.actuals = normalizedGoal.actuals || existing.actuals;
    return;
  }
  state.goals.push(normalizedGoal);
}

function inferRowsFromMatrix(matrix) {
  const cleanRows = matrix
    .map((row) => row.map((cell) => String(cell ?? "").trim()))
    .filter((row) => row.some(Boolean));

  if (!cleanRows.length) return [];

  const headerIndex = cleanRows.findIndex((row) => {
    const joined = normalizeText(row.join(" "));
    return joined.includes("mes") && (joined.includes("meta") || joined.includes("ano"));
  });

  if (headerIndex >= 0) {
    return rowsFromHeader(cleanRows.slice(headerIndex));
  }

  return rowsFromLooseText(cleanRows.map((row) => row.join(" ")).join("\n"));
}

function rowsFromHeader(rows) {
  const header = rows[0].map(normalizeText);
  const indexFor = (...keys) =>
    header.findIndex((label) => keys.some((key) => label === key || label.includes(key)));

  const monthIndex = indexFor("mes", "month", "periodo", "competencia");
  const yearIndex = indexFor("ano", "year");
  const meta1Index = indexFor("meta 1", "meta1", "objetivo 1", "goal 1");
  const meta2Index = indexFor("meta 2", "meta2", "objetivo 2", "goal 2");
  const meta3Index = indexFor("meta 3", "meta3", "objetivo 3", "goal 3");
  const totalIndex = indexFor("meta total", "total", "meta");

  return rows
    .slice(1)
    .map((row) => {
      const month = parseMonth(row[monthIndex]);
      if (!month) return null;

      const total = parseNumber(row[totalIndex]);
      const meta1 = parseNumber(row[meta1Index]);
      const meta2 = parseNumber(row[meta2Index]);
      const meta3 = parseNumber(row[meta3Index]);

      return {
        year: yearIndex >= 0 ? parseYear(row[yearIndex]) : currentYear,
        month,
        targets: meta1 || meta2 || meta3 ? [meta1, meta2, meta3] : [total, 0, 0],
        actuals: [0, 0, 0],
      };
    })
    .filter((row) => row && sum(row.targets) > 0);
}

function rowsFromLooseText(text) {
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const month = parseMonth(line);
      if (!month) return null;
      const year = parseYear(line);
      const values = line.match(/(?:R\$\s*)?-?\d[\d.,]*/g) || [];
      const numbers = values.map(parseNumber).filter((value) => value > 12 && value !== year);
      if (!numbers.length) return null;
      return {
        year,
        month,
        targets: [numbers[0] || 0, numbers[1] || 0, numbers[2] || 0],
        actuals: [0, 0, 0],
      };
    })
    .filter(Boolean);
}

async function parseFile(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  if (["xlsx", "xls", "csv"].includes(extension)) return parseSpreadsheet(file);
  if (extension === "docx") return parseDocx(file);
  if (extension === "pdf") return parsePdf(file);
  throw new Error("Formato não suportado.");
}

async function parseSpreadsheet(file) {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
  return inferRowsFromMatrix(matrix);
}

async function parseDocx(file) {
  const buffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer: buffer });
  return rowsFromLooseText(result.value);
}

async function parsePdf(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  let text = "";
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines = new Map();

    content.items.forEach((item) => {
      const y = Math.round(item.transform[5]);
      const current = lines.get(y) || [];
      current.push(item.str);
      lines.set(y, current);
    });

    text += `${[...lines.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, values]) => values.join(" "))
      .join("\n")}\n`;
  }
  return rowsFromLooseText(text);
}

function renderYearOptions() {
  const years = getAvailableYears();
  if (!years.includes(Number(state.selectedYear))) state.selectedYear = years[0];

  els.yearFilter.innerHTML = years
    .map((year) => `<option value="${year}" ${year === Number(state.selectedYear) ? "selected" : ""}>${year}</option>`)
    .join("");
}

function renderMonthOptions() {
  els.actualMonth.innerHTML = monthNames
    .map((month, index) => `<option value="${index + 1}">${month}</option>`)
    .join("");
  els.actualYear.value = state.selectedYear;
}

function renderDashboard() {
  const goals = goalsForYear();
  const annualTarget = annualTargetValue(goals, 0);
  const annualActual = sum(goals.map(actualValue));
  const gap = Math.max(annualTarget - annualActual, 0);
  const best = goals
    .map((goal) => ({
      ...goal,
      level: reachedLevel(goal),
      score: percent(actualValue(goal), targetValue(goal, 0)),
      topScore: percent(actualValue(goal), targetValue(goal, 2)),
    }))
    .sort((a, b) => b.level - a.level || b.topScore - a.topScore || b.score - a.score)[0];

  els.heroTitle.textContent = `${state.clientName}: metas de ${state.selectedYear}`;
  els.heroSubtitle.textContent = state.isDemo
    ? "Dados de exemplo. Importe uma planilha ou lance metas para iniciar o cliente real."
    : `${goals.length} meses planejados com acompanhamento das metas 1, 2 e 3.`;
  els.annualTarget.textContent = money(annualTarget);
  els.annualTargetHint.textContent = `${goals.length} meses planejados`;
  els.annualActual.textContent = money(annualActual);
  els.annualActualHint.textContent = `${percent(annualActual, annualTarget)}% da Meta 1`;
  els.annualGap.textContent = money(gap);
  els.annualGapHint.textContent = gap ? "para cumprir a meta anual" : "Meta anual atingida";
  els.bestMonth.textContent = best ? monthShort[best.month - 1] : "-";
  els.bestMonthHint.textContent = best ? `${reachedLabel(best)} (${best.score}% da Meta 1)` : "Sem dados até agora";

  renderMonthlyChart(goals);
  renderCategoryChart(goals);
  renderGoalRows(goals);
}

function renderMonthlyChart(goals) {
  const byMonth = new Map(goals.map((goal) => [goal.month, goal]));
  const maxValue = Math.max(1, ...goals.flatMap((goal) => [targetValue(goal, 0), actualValue(goal)]));

  els.monthlyChart.innerHTML = monthNames
    .map((_, index) => {
      const goal = byMonth.get(index + 1);
      const target = goal ? targetValue(goal, 0) : 0;
      const actual = goal ? actualValue(goal) : 0;
      const targetHeight = Math.max(2, (target / maxValue) * 100);
      const actualHeight = Math.max(2, (actual / maxValue) * 100);

      return `
        <div class="month-bar" title="${monthNames[index]}: realizado ${money(actual)} | Meta 1 ${money(target)}">
          <div class="bar-track">
            <span class="bar-target" style="height:${target ? targetHeight : 0}%"></span>
            <span class="bar-actual" style="height:${actual ? actualHeight : 0}%"></span>
          </div>
          <span class="month-label">${monthShort[index]}</span>
        </div>
      `;
    })
    .join("");
}

function renderCategoryChart(goals) {
  const targets = [0, 1, 2].map((index) => sum(goals.map((goal) => goal.targets[index] || 0)));
  const annualActual = sum(goals.map(actualValue));

  els.categoryChart.innerHTML = [0, 1, 2]
    .map((index) => {
      const hit = percent(annualActual, targets[index]);
      return `
        <div class="category-row">
          <div class="category-top">
            <strong>Meta ${index + 1}</strong>
            <span>${money(annualActual)} / ${money(targets[index])} (${hit}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${Math.min(hit, 100)}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderGoalRows(goals) {
  if (!goals.length) {
    els.goalRows.innerHTML = `<tr><td colspan="6" class="empty-state">Importe metas para começar o acompanhamento.</td></tr>`;
    return;
  }

  els.goalRows.innerHTML = goals
    .map((goal) => {
      const actual = actualValue(goal);
      const hit = percent(actual, targetValue(goal, 0));
      const level = reachedLevel(goal);
      const statusClass = level >= 1 ? "done" : hit >= 75 ? "watch" : "late";
      const statusText = level >= 1 ? `Atingiu Meta ${level}` : hit >= 75 ? "Em ritmo" : "Atenção";
      return `
        <tr>
          <td>${monthNames[goal.month - 1]}</td>
          <td>${money(actual)}</td>
          <td>${money(targetValue(goal, 0))}</td>
          <td>${money(targetValue(goal, 1))}</td>
          <td>${money(targetValue(goal, 2))}</td>
          <td>${hit}%</td>
          <td><span class="status-pill ${statusClass}">${statusText}</span></td>
        </tr>
      `;
    })
    .join("");
}

function renderPreview(rows) {
  state.pendingImport = rows;
  els.previewWrap.classList.toggle("is-hidden", rows.length === 0);
  els.previewRows.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>${monthNames[row.month - 1]}</td>
          <td>${row.year}</td>
          <td>${money(row.targets[0])}</td>
          <td>${money(row.targets[1])}</td>
          <td>${money(row.targets[2])}</td>
        </tr>
      `,
    )
    .join("");
}

function renderAll() {
  els.clientName.value = state.clientName;
  renderYearOptions();
  renderMonthOptions();
  renderDashboard();
  lucide.createIcons();
}

async function handleFile(file) {
  if (!file) return;
  els.importStatus.textContent = `Lendo ${file.name}...`;
  renderPreview([]);

  try {
    const rows = await parseFile(file);
    if (!rows.length) {
      els.importStatus.textContent =
        "Não encontrei metas. Use as colunas Mês, Ano, Meta 1, Meta 2 e Meta 3, ou baixe o modelo CSV.";
      return;
    }
    els.importStatus.textContent = `${rows.length} metas detectadas. Revise a prévia e salve.`;
    renderPreview(rows);
  } catch (error) {
    els.importStatus.textContent = error.message || "Não foi possível importar o arquivo.";
  }
}

async function savePendingImport() {
  if (state.isDemo) {
    state.goals = [];
    state.isDemo = false;
  }

  state.pendingImport.forEach((goal) => {
    const existing = getGoal(goal.year, goal.month);
    upsertGoal({
      ...goal,
      actuals: existing?.actuals || [0, 0, 0],
    });
  });

  state.selectedYear = state.pendingImport[0]?.year || state.selectedYear;
  state.pendingImport = [];
  els.importStatus.textContent = "Metas salvas no painel.";
  renderPreview([]);
  await persist();
  renderAll();
}

function exportCsv() {
  const rows = [
    ["Mês", "Ano", "Meta 1", "Meta 2", "Meta 3", "Realizado"],
    ...state.goals
      .sort((a, b) => a.year - b.year || a.month - b.month)
      .map((goal) => [
        monthNames[goal.month - 1],
        goal.year,
        ...goal.targets,
        actualValue(goal),
      ]),
  ];

  const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\n");
  downloadBlob(csv, `metas-${normalizeText(state.clientName).replace(/\s+/g, "-") || "cliente"}.csv`, "text/csv");
}

function downloadTemplate() {
  const csv = [
    ["Mês", "Ano", "Meta 1", "Meta 2", "Meta 3"],
    ["Janeiro", currentYear, 50000, 30000, 20000],
    ["Fevereiro", currentYear, 52000, 32000, 21000],
    ["Março", currentYear, 54000, 34000, 22000],
  ]
    .map((row) => row.join(";"))
    .join("\n");

  downloadBlob(csv, "modelo-metas-cara.csv", "text/csv");
}

function downloadBlob(content, name, type) {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function wireEvents() {
  els.clientName.addEventListener("input", (event) => {
    state.clientName = event.target.value.trim() || "Cliente principal";
    persist();
    renderDashboard();
  });

  els.yearFilter.addEventListener("change", (event) => {
    state.selectedYear = Number(event.target.value);
    els.actualYear.value = state.selectedYear;
    persist();
    renderDashboard();
  });

  els.fileInput.addEventListener("change", (event) => handleFile(event.target.files[0]));

  ["dragenter", "dragover"].forEach((eventName) => {
    els.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      els.dropZone.classList.add("is-dragging");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    els.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      els.dropZone.classList.remove("is-dragging");
    });
  });

  els.dropZone.addEventListener("drop", (event) => handleFile(event.dataTransfer.files[0]));
  els.saveImport.addEventListener("click", savePendingImport);
  els.exportCsv.addEventListener("click", exportCsv);
  els.downloadTemplate.addEventListener("click", downloadTemplate);

  els.clearData.addEventListener("click", async () => {
    if (!confirm("Limpar todas as metas salvas neste navegador?")) return;
    localStorage.removeItem(STORE_KEY);
    state.goals = [];
    state.isDemo = false;
    state.pendingImport = [];
    state.selectedYear = currentYear;
    els.importStatus.textContent = "Dados limpos.";
    renderPreview([]);
    await resetServerState();
    renderAll();
  });

  els.actualForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const year = Number(els.actualYear.value) || currentYear;
    const month = Number(els.actualMonth.value);
    if (state.isDemo) {
      state.goals = [];
      state.isDemo = false;
    }
    const existing = getGoal(year, month);
    upsertGoal({
      year,
      month,
      targets: existing?.targets || [0, 0, 0],
      actuals: [parseNumber(els.actual1.value), 0, 0],
    });
    state.selectedYear = year;
    await persist();
    renderAll();
  });
}

loadState();
wireEvents();
renderAll();
loadServerState();
