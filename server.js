import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { machines, regionStats, services } from "./public/catalog-data.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const leadsPath = path.join(__dirname, "data", "leads.json");
const port = Number(process.env.PORT || 4173);

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function send(res, status, body, type = "application/json; charset=utf-8", method = "GET") {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": type.startsWith("image/") ? "public, max-age=86400" : "no-cache"
  });
  res.end(method === "HEAD" ? undefined : body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

function cleanString(value, limit = 180) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

function validateLead(payload) {
  const lead = {
    name: cleanString(payload.name, 80),
    phone: cleanString(payload.phone, 40),
    machineId: cleanString(payload.machineId, 40),
    area: cleanString(payload.area, 40),
    message: cleanString(payload.message, 260)
  };

  if (lead.name.length < 2) return { error: "Укажите имя." };
  if (!/^[+()\d\s-]{7,40}$/.test(lead.phone)) return { error: "Проверьте номер телефона." };
  if (!machines.some((machine) => machine.id === lead.machineId)) return { error: "Выберите технику из каталога." };

  return { lead };
}

async function saveLead(lead) {
  await fs.mkdir(path.dirname(leadsPath), { recursive: true });
  let leads = [];

  try {
    leads = JSON.parse(await fs.readFile(leadsPath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const savedLead = {
    id: `lead-${Date.now()}`,
    createdAt: new Date().toISOString(),
    ...lead
  };
  leads.unshift(savedLead);
  await fs.writeFile(leadsPath, `${JSON.stringify(leads, null, 2)}\n`);
  return savedLead;
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(publicDir, requested));

  if (!filePath.startsWith(publicDir)) {
    send(res, 403, "Forbidden", "text/plain; charset=utf-8", req.method);
    return;
  }

  try {
    const file = await fs.readFile(filePath);
    send(res, 200, file, mime[path.extname(filePath)] || "application/octet-stream", req.method);
  } catch (error) {
    if (error.code === "ENOENT") {
      send(res, 404, "Not found", "text/plain; charset=utf-8", req.method);
      return;
    }
    throw error;
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/api/machines") {
      send(res, 200, JSON.stringify({ machines, regionStats, services }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/leads") {
      const payload = await readBody(req);
      const result = validateLead(payload);

      if (result.error) {
        send(res, 400, JSON.stringify({ ok: false, error: result.error }));
        return;
      }

      const lead = await saveLead(result.lead);
      send(res, 201, JSON.stringify({ ok: true, lead }));
      return;
    }

    if (req.method === "GET" || req.method === "HEAD") {
      await serveStatic(req, res);
      return;
    }

    send(res, 405, JSON.stringify({ ok: false, error: "Method not allowed" }));
  } catch (error) {
    console.error(error);
    send(res, 500, JSON.stringify({ ok: false, error: "Server error" }));
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Stavropol Agro running at http://127.0.0.1:${port}`);
});
