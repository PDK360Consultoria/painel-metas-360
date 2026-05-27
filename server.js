const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { existsSync } = require("node:fs");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const MAX_BODY_SIZE = 1_000_000;

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function defaultStore() {
  return {
    clientName: "Cliente principal",
    goals: [],
    selectedYear: new Date().getFullYear(),
    updatedAt: null,
  };
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  if (!existsSync(DATA_FILE)) {
    await writeStore(defaultStore());
  }
}

async function readStore() {
  await ensureDataFile();
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    return normalizeStore(JSON.parse(raw));
  } catch {
    const fallback = defaultStore();
    await writeStore(fallback);
    return fallback;
  }
}

async function writeStore(store) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const normalized = normalizeStore(store);
  normalized.updatedAt = new Date().toISOString();
  await fs.writeFile(DATA_FILE, `${JSON.stringify(normalized, null, 2)}\n`, "utf-8");
  return normalized;
}

function normalizeStore(input) {
  const fallback = defaultStore();
  const goals = Array.isArray(input?.goals) ? input.goals : [];

  return {
    clientName: sanitizeText(input?.clientName || fallback.clientName).slice(0, 90),
    goals: goals.map(normalizeGoal).filter(Boolean),
    selectedYear: normalizeYear(input?.selectedYear) || fallback.selectedYear,
    updatedAt: input?.updatedAt || null,
  };
}

function normalizeGoal(goal) {
  const year = normalizeYear(goal?.year);
  const month = Number(goal?.month);
  if (!year || !Number.isInteger(month) || month < 1 || month > 12) return null;

  return {
    year,
    month,
    targets: normalizeValues(goal?.targets),
    actuals: normalizeValues(goal?.actuals),
  };
}

function normalizeValues(values) {
  return [0, 1, 2].map((index) => {
    const value = Number(Array.isArray(values) ? values[index] : 0);
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
  });
}

function normalizeYear(value) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1900 && year <= 2200 ? year : null;
}

function sanitizeText(value) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

async function readRequestBody(request) {
  let size = 0;
  const chunks = [];

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_SIZE) {
      throw Object.assign(new Error("Payload muito grande."), { statusCode: 413 });
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf-8");
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

function sendError(response, statusCode, message) {
  sendJson(response, statusCode, { error: message });
}

async function handleApi(request, response, pathname) {
  if (pathname === "/api/health") {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (pathname !== "/api/state") {
    sendError(response, 404, "Endpoint não encontrado.");
    return;
  }

  if (request.method === "GET") {
    sendJson(response, 200, await readStore());
    return;
  }

  if (request.method === "PUT") {
    const body = await readRequestBody(request);
    const parsed = body ? JSON.parse(body) : {};
    sendJson(response, 200, await writeStore(parsed));
    return;
  }

  if (request.method === "DELETE") {
    const reset = await writeStore(defaultStore());
    sendJson(response, 200, reset);
    return;
  }

  response.writeHead(405, { Allow: "GET, PUT, DELETE" });
  response.end();
}

async function serveStatic(response, pathname) {
  const requestedPath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const filePath = path.normalize(path.join(ROOT, requestedPath));

  if (!filePath.startsWith(ROOT)) {
    sendError(response, 403, "Acesso negado.");
    return;
  }

  try {
    const content = await fs.readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const noStore = [".html", ".js", ".css"].includes(extension);
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
      "Cache-Control": noStore ? "no-store" : "public, max-age=3600",
    });
    response.end(content);
  } catch {
    sendError(response, 404, "Arquivo não encontrado.");
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url.pathname);
      return;
    }

    await serveStatic(response, url.pathname);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    sendError(response, statusCode, statusCode === 500 ? "Erro interno do servidor." : error.message);
  }
});

server.listen(PORT, () => {
  console.log(`360 Consultoria | Painel de Metas`);
  console.log(`Servidor: http://localhost:${PORT}`);
  console.log(`Dados: ${DATA_FILE}`);
});
