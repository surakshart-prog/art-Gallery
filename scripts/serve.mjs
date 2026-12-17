import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import nodemailer from "nodemailer";

const root = resolve(process.argv[2] || ".");
const configuredBasePath = (process.env.APP_BASE_PATH || "").replace(/^\/+|\/+$/g, "");
if (configuredBasePath && !configuredBasePath.split("/").every((part) => /^[a-zA-Z0-9_-]+$/.test(part))) {
  throw new Error("APP_BASE_PATH must be a URL path such as /gallery, without dots or query strings.");
}
const appBasePath = configuredBasePath ? `/${configuredBasePath}` : "";
const contentFile = resolve(process.env.CONTENT_FILE || `${root}/data/site.json`);
const uploadDir = resolve(process.env.UPLOAD_DIR || `${root}/uploads`);
const production = process.env.NODE_ENV === "production" || process.argv.includes("--production");
const port = Number(process.env.PORT || (production ? 8080 : 4173));
const adminUsername = (process.env.ADMIN_USERNAME || "").trim();
const adminPassword = process.env.ADMIN_PASSWORD || "";
const smtpHost = process.env.SMTP_HOST || "";
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpSecure = process.env.SMTP_SECURE === undefined ? smtpPort === 465 : process.env.SMTP_SECURE === "true";
const smtpUser = process.env.SMTP_USER || "";
const smtpPassword = process.env.SMTP_PASSWORD || "";
const mailFrom = process.env.MAIL_FROM || smtpUser;
const host = production ? "0.0.0.0" : "127.0.0.1";
const sessionLifetime = 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const inquiryAttempts = new Map();
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp"
};

if (adminUsername.length < 3 || adminUsername.length > 100) {
  throw new Error("Set ADMIN_USERNAME to a unique ID between 3 and 100 characters before starting the server.");
}
if (adminPassword.length < 16) {
  throw new Error("Set ADMIN_PASSWORD to a unique password with at least 16 characters before starting the server.");
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

function getCookie(request, name) {
  const cookies = request.headers.cookie || "";
  const entry = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : "";
}

function getSession(request) {
  const token = getCookie(request, "dailo_admin");
  const expiresAt = sessions.get(token);
  if (!expiresAt || expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function isAuthorized(request) {
  return getSession(request);
}

function verifySameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return false;
  const forwardedHost = (request.headers["x-forwarded-host"] || request.headers.host).split(",")[0].trim();
  const forwardedProto = (request.headers["x-forwarded-proto"] || (request.socket.encrypted ? "https" : "http")).split(",")[0].trim();
  return origin === `${forwardedProto}://${forwardedHost}`;
}

async function readJsonBody(request, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) {
      const error = new Error("Request body is too large.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request must contain valid JSON.");
    error.status = 400;
    throw error;
  }
}

function compareCredential(candidate, expectedCredential) {
  if (typeof candidate !== "string") return false;
  const expected = Buffer.from(expectedCredential);
  const actual = Buffer.from(candidate);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isImageSource(value) {
  if (typeof value !== "string") return false;
  if (/^https:\/\//i.test(value)) return true;
  const parts = value.replace(/^\//, "").split("/");
  return ["assets", "uploads"].includes(parts[0]) && parts.length > 1 &&
    parts.every((part) => part !== "" && part !== "." && part !== ".." && /^[a-zA-Z0-9._-]+$/.test(part));
}

function invalid(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function requiredText(value, label, maximum) {
  if (typeof value !== "string" || !value.trim() || value.length > maximum) {
    throw invalid(`${label} is required and must be no more than ${maximum} characters.`);
  }
  return value.trim();
}

function validateTextObject(value, fields, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid(`${label} content is incomplete.`);
  return Object.fromEntries(Object.entries(fields).map(([field, maximum]) =>
    [field, requiredText(value[field], `${label} ${field}`, maximum)]));
}

function validateRecords(records, name, fields, limit, imageField = "image") {
  if (!Array.isArray(records) || records.length > limit) throw invalid(`Keep ${name} to ${limit} records or fewer.`);
  const seen = new Set();
  return records.map((record) => {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        typeof record.id !== "string" || !/^[a-z0-9-]{1,100}$/.test(record.id) || seen.has(record.id)) {
      throw invalid(`Each ${name} record needs a unique lowercase content ID.`);
    }
    seen.add(record.id);
    const result = { id: record.id };
    for (const [field, maximum] of Object.entries(fields)) {
      if (field === "price" || field === "rating") {
        const numeric = Number(record[field]);
        const minimum = field === "rating" ? 1 : 0;
        const maximum = field === "rating" ? 5 : 1000000000;
        if (!Number.isFinite(numeric) || numeric < minimum || numeric > maximum ||
            (field === "rating" && !Number.isInteger(numeric))) {
          throw invalid(field === "rating" ? "Review ratings must be whole numbers from 1 to 5." : "Product prices must be valid non-negative amounts.");
        }
        result[field] = numeric;
      } else {
        const fieldValue = field === "year" && typeof record[field] === "number" ? String(record[field]) : record[field];
        result[field] = requiredText(fieldValue, `${name} ${field}`, maximum);
      }
    }
    if (imageField && !isImageSource(result[imageField])) throw invalid(`${name} images must be HTTPS URLs or paths inside assets/.`);
    return result;
  });
}

function validateSite(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid("Website content is incomplete.");
  const siteInput = { ...value.site, contactEmail: value.site?.contactEmail || "info@dailoart.com.np" };
  const site = validateTextObject(siteInput, { name: 100, location: 140, tagline: 160, currency: 3, contactEmail: 254, mapUrl: 2048, mapEmbedUrl: 2048 }, "Gallery");
  if (!/^[A-Z]{3}$/.test(site.currency)) throw invalid("Currency must be a three-letter uppercase code such as NPR.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.contactEmail)) throw invalid("Gallery contact email must be a valid email address.");
  const socialInput = value.site.socialLinks ?? {};
  if (!socialInput || typeof socialInput !== "object" || Array.isArray(socialInput)) {
    throw invalid("Gallery social links must be a set of profile URLs.");
  }
  site.socialLinks = Object.fromEntries(["facebook", "instagram", "tiktok", "youtube"].map((platform) => {
    const rawUrl = socialInput[platform] ?? "";
    if (typeof rawUrl !== "string" || rawUrl.length > 2048) {
      throw invalid(`${platform} profile URL must be no more than 2048 characters.`);
    }
    if (!rawUrl.trim()) return [platform, ""];
    let url;
    try {
      url = new URL(rawUrl.trim());
    } catch {
      throw invalid(`${platform} profile URL must be a valid HTTPS URL.`);
    }
    if (url.protocol !== "https:") throw invalid(`${platform} profile URL must be an HTTPS URL.`);
    return [platform, url.href];
  }));
  for (const key of ["mapUrl", "mapEmbedUrl"]) {
    if (!/^https:\/\//i.test(site[key])) throw invalid(`${key} must be an HTTPS URL.`);
  }
  const homepage = value.homepage;
  if (!homepage || typeof homepage !== "object" || Array.isArray(homepage)) throw invalid("Homepage content is incomplete.");
  const hero = validateTextObject(homepage.hero, {
    eyebrow: 100, title: 100, emphasis: 100, description: 600, image: 2048, imageAlt: 240
  }, "Homepage hero");
  if (!isImageSource(hero.image)) throw invalid("Homepage hero image must be an HTTPS URL or a path inside assets/.");
  const reviewSectionInput = homepage.reviewSection ?? {};
  if (!reviewSectionInput || typeof reviewSectionInput !== "object" || Array.isArray(reviewSectionInput)) {
    throw invalid("Homepage visitor review section settings are invalid.");
  }
  const reviewSection = {
    eyebrow: requiredText(reviewSectionInput.eyebrow ?? "NOTES FROM OUR VISITORS", "Review section heading", 100),
    title: requiredText(reviewSectionInput.title ?? "Words from visitors", "Review section title", 100),
    autoplay: reviewSectionInput.autoplay ?? true,
    intervalSeconds: Number(reviewSectionInput.intervalSeconds ?? 6)
  };
  if (typeof reviewSection.autoplay !== "boolean") {
    throw invalid("Review autoplay must be enabled or disabled.");
  }
  if (!Number.isInteger(reviewSection.intervalSeconds) || reviewSection.intervalSeconds < 3 || reviewSection.intervalSeconds > 30) {
    throw invalid("Review autoplay interval must be between 3 and 30 seconds.");
  }
  if (!Array.isArray(homepage.featuredArtworkIds) || homepage.featuredArtworkIds.length > 8 ||
      homepage.featuredArtworkIds.some((id) => typeof id !== "string") ||
      new Set(homepage.featuredArtworkIds).size !== homepage.featuredArtworkIds.length) {
    throw invalid("Select up to eight unique artworks for the homepage.");
  }
  const homepageData = {
    hero,
    reviewSection,
    featuredArtworkIds: homepage.featuredArtworkIds
  };
  const pages = {
    home: validateTextObject(value.pages?.home, {
      collectionEyebrow: 160, collectionTitle: 160, artistsEyebrow: 160,
      artistsTitle: 160, exhibitionsEyebrow: 160, exhibitionsTitle: 160, shopEyebrow: 160,
      shopTitle: 160, visitEyebrow: 160, visitLineOne: 160, visitLineTwo: 160, visitDescription: 240
    }, "Homepage sections"),
    collection: validateTextObject(value.pages?.collection, { eyebrow: 100, title: 120, description: 600 }, "Collection page"),
    artists: validateTextObject(value.pages?.artists, { eyebrow: 100, title: 120, description: 600 }, "Artists page"),
    exhibitions: validateTextObject(value.pages?.exhibitions, { eyebrow: 100, title: 120, description: 600 }, "Exhibitions page"),
    shop: validateTextObject(value.pages?.shop, { eyebrow: 100, title: 120, description: 600, notice: 400 }, "Shop page"),
    visit: validateTextObject(value.pages?.visit, {
      eyebrow: 100, title: 120, description: 600, visitLineOne: 100, visitLineTwo: 100,
      locationLabel: 80, hoursLabel: 80, openingHours: 400,
      bookingEyebrow: 100, bookingTitle: 120, bookingDescription: 500, mapEyebrow: 100, mapTitle: 120
    }, "Visit page")
  };
  const artworks = validateRecords(value.artworks, "artworks", {
    title: 120, artist: 120, year: 12, medium: 80, image: 2048, alt: 240, description: 600
  }, 250);
  const artists = validateRecords(value.artists, "artists", {
    name: 120, medium: 100, location: 100, image: 2048, bio: 1200
  }, 100);
  const exhibitions = validateRecords(value.exhibitions, "exhibitions", {
    title: 140, date: 100, venue: 120, image: 2048, alt: 240, description: 1000
  }, 100);
  const products = validateRecords(value.products, "products", {
    name: 140, detail: 180, price: 16, image: 2048, alt: 240
  }, 150);
  const reviews = validateRecords(value.reviews || [], "reviews", {
    author: 120, rating: 1, text: 1200
  }, 100, null);
  const artworkIds = new Set(artworks.map((artwork) => artwork.id));
  if (homepageData.featuredArtworkIds.some((id) => !artworkIds.has(id))) {
    throw invalid("Homepage highlights must refer to existing artwork records.");
  }
  return { site, homepage: homepageData, pages, artworks, artists, exhibitions, products, reviews };
}

async function saveSite(siteData) {
  await mkdir(dirname(contentFile), { recursive: true });
  const temporaryFile = `${contentFile}.${randomBytes(8).toString("hex")}.tmp`;
  await writeFile(temporaryFile, `${JSON.stringify(siteData, null, 2)}\n`, { flag: "wx" });
  await rename(temporaryFile, contentFile);
}

async function ensureSiteFile() {
  try {
    await stat(contentFile);
    return;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const seed = await readFile(resolve(root, "data/site.json"));
  await mkdir(dirname(contentFile), { recursive: true });
  try {
    await writeFile(contentFile, seed, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}

function setSessionCookie(response, request, token) {
  const secure = production || request.socket.encrypted || request.headers["x-forwarded-proto"] === "https";
  response.setHeader("Set-Cookie", `dailo_admin=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionLifetime / 1000}${secure ? "; Secure" : ""}`);
}

async function handleImageUpload(request, response) {
  const contentType = (request.headers["content-type"] || "").split(";")[0].toLowerCase();
  const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
  const extension = extensions[contentType];
  if (!extension) return sendJson(response, 415, { error: "Upload a JPEG, PNG, WebP, or GIF image." });
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 8 * 1024 * 1024) return sendJson(response, 413, { error: "Images must be 8 MB or smaller." });
    chunks.push(chunk);
  }
  const image = Buffer.concat(chunks);
  const validSignature =
    (extension === "jpg" && image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) ||
    (extension === "png" && image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (extension === "webp" && image.length >= 12 && image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP") ||
    (extension === "gif" && image.length >= 6 && ["GIF87a", "GIF89a"].includes(image.toString("ascii", 0, 6)));
  if (!validSignature) return sendJson(response, 400, { error: "The uploaded file does not match its image type." });
  await mkdir(uploadDir, { recursive: true });
  const filename = `${randomBytes(12).toString("hex")}.${extension}`;
  await writeFile(resolve(uploadDir, filename), image, { flag: "wx" });
  sendJson(response, 201, { path: `uploads/${filename}` });
}

function handleLogin(request, response) {
  const address = request.socket.remoteAddress || "unknown";
  const attempts = loginAttempts.get(address) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
  if (attempts.resetAt <= Date.now()) {
    attempts.count = 0;
    attempts.resetAt = Date.now() + 15 * 60 * 1000;
  }
  if (attempts.count >= 8) return sendJson(response, 429, { error: "Too many sign-in attempts. Try again later." });
  attempts.count += 1;
  loginAttempts.set(address, attempts);

  return readJsonBody(request).then((body) => {
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        typeof body.username !== "string" || !compareCredential(body.username.trim(), adminUsername) ||
        !compareCredential(body.password, adminPassword)) {
      return sendJson(response, 401, { error: "Administrator ID or password did not match." });
    }
    loginAttempts.delete(address);
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, Date.now() + sessionLifetime);
    setSessionCookie(response, request, token);
    sendJson(response, 200, { authenticated: true });
  });
}

function enforceInquiryLimit(request) {
  const address = request.socket.remoteAddress || "unknown";
  const now = Date.now();
  const current = inquiryAttempts.get(address);
  if (current && current.resetAt > now && current.count >= 5) {
    throw Object.assign(new Error("Too many inquiries. Please try again later."), { status: 429 });
  }
  const attempts = !current || current.resetAt <= now
    ? { count: 1, resetAt: now + 15 * 60 * 1000 }
    : { count: current.count + 1, resetAt: current.resetAt };
  inquiryAttempts.set(address, attempts);
}

function createMailTransporter() {
  if (!smtpHost || !smtpUser || !smtpPassword || !mailFrom) {
    throw Object.assign(new Error("Email delivery is not configured. Please contact the gallery directly."), { status: 503 });
  }
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    throw Object.assign(new Error("Email delivery is unavailable because the SMTP port is invalid."), { status: 503 });
  }
  return nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: { user: smtpUser, pass: smtpPassword },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000
  });
}

async function handleInquiry(request, response) {
  if (!verifySameOrigin(request)) {
    sendJson(response, 403, { error: "The request origin could not be verified." });
    return;
  }
  try {
    enforceInquiryLimit(request);
    const body = await readJsonBody(request, 16384);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw invalid("Inquiry details are incomplete.");
    const allowedTypes = new Set(["contact", "artwork", "visit", "order"]);
    if (!allowedTypes.has(body.type)) throw invalid("Choose a valid inquiry type.");
    const name = requiredText(body.name, "Name", 120);
    const email = requiredText(body.email, "Email", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid("Enter a valid email address.");
    const subject = requiredText(body.subject, "Subject", 160).replace(/[\r\n]+/g, " ");
    const message = requiredText(body.message, "Message", 5000);
    const siteData = JSON.parse(await readFile(contentFile, "utf8"));
    const recipient = siteData.site?.contactEmail || "info@dailoart.com.np";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      throw Object.assign(new Error("Gallery contact email is not configured correctly."), { status: 503 });
    }
    const labels = {
      contact: "Website contact",
      artwork: "Artwork inquiry",
      visit: "Visit request",
      order: "Shop order request"
    };
    const transporter = createMailTransporter();
    await transporter.sendMail({
      from: mailFrom,
      to: recipient,
      replyTo: email,
      subject: `[Dailo Art] ${subject}`,
      text: [
        `${labels[body.type]} from ${name}`,
        `Reply to: ${email}`,
        "",
        message
      ].join("\n")
    });

    let confirmationSent = true;
    try {
      await transporter.sendMail({
        from: mailFrom,
        to: email,
        replyTo: recipient,
        subject: `We received your inquiry — Dailo Art`,
        text: [
          `Hello ${name},`,
          "",
          "Thank you for contacting Dailo Art. We have received your message and will get back to you.",
          "",
          `Subject: ${subject}`,
          "",
          "Your message:",
          message,
          "",
          "Dailo Art · Kathmandu, Nepal"
        ].join("\n")
      });
    } catch (error) {
      confirmationSent = false;
      console.error("Could not send inquiry confirmation email.", error.message);
    }
    sendJson(response, 200, { sent: true, confirmationSent });
  } catch (error) {
    if (error.status) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    console.error("Could not deliver inquiry email.", error.message);
    sendJson(response, 502, { error: "We couldn't send your request. Please try again later or contact the gallery directly." });
  }
}

async function handleApi(request, response, pathname) {
  if (request.method === "GET" && pathname === "/api/site") {
    try {
      const data = await readFile(contentFile, "utf8");
      sendJson(response, 200, JSON.parse(data));
    } catch (error) {
      console.error("Could not read website content.", error);
      sendJson(response, 500, { error: "Website content is unavailable." });
    }
    return true;
  }
  if (request.method === "GET" && pathname === "/api/admin/status") {
    sendJson(response, 200, { requiresPassword: true, authenticated: isAuthorized(request) });
    return true;
  }
  if (request.method === "POST" && pathname === "/api/inquiries") {
    await handleInquiry(request, response);
    return true;
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) && pathname.startsWith("/api/admin/") && !verifySameOrigin(request)) {
    sendJson(response, 403, { error: "The request origin could not be verified." });
    return true;
  }
  if (request.method === "POST" && pathname === "/api/admin/login") {
    await handleLogin(request, response);
    return true;
  }
  if (request.method === "POST" && pathname === "/api/admin/logout") {
    const token = getCookie(request, "dailo_admin");
    sessions.delete(token);
    response.setHeader("Set-Cookie", "dailo_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    sendJson(response, 200, { authenticated: false });
    return true;
  }
  if (request.method === "POST" && pathname === "/api/admin/upload") {
    if (!isAuthorized(request)) {
      sendJson(response, 401, { error: "Sign in to upload images." });
      return true;
    }
    try {
      await handleImageUpload(request, response);
    } catch (error) {
      console.error("Could not save uploaded image.", error);
      if (!response.headersSent) sendJson(response, 500, { error: "Image upload failed." });
    }
    return true;
  }
  if (request.method === "PUT" && pathname === "/api/admin/site") {
    if (!isAuthorized(request)) {
      sendJson(response, 401, { error: "Sign in to publish website changes." });
      return true;
    }
    try {
      const body = await readJsonBody(request);
      const siteData = validateSite(body);
      await saveSite(siteData);
      sendJson(response, 200, { saved: true });
    } catch (error) {
      console.error("Could not publish website content.", error);
      sendJson(response, error.status || 500, { error: error.status ? error.message : "Website changes could not be published." });
    }
    return true;
  }
  if (pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "API endpoint not found." });
    return true;
  }
  return false;
}

async function serveStatic(request, response, pathname) {
  const isUpload = pathname.startsWith("/uploads/");
  const base = isUpload ? uploadDir : root;
  const requested = isUpload
    ? resolve(uploadDir, `.${pathname.slice("/uploads".length)}`)
    : resolve(root, `.${pathname}`);
  if (requested !== base && !requested.startsWith(`${base}${sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  const target = await stat(requested).then((info) => info.isDirectory() ? resolve(requested, "index.html") : requested);
  let content = await readFile(target);
  if (extname(target) === ".html") {
    content = Buffer.from(content.toString("utf8").replaceAll("{{APP_BASE_PATH}}", appBasePath));
  }
  response.writeHead(200, {
    "Content-Type": mimeTypes[extname(target)] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(content);
}

await ensureSiteFile();

createServer(async (request, response) => {
  let pathname;
  try {
    const requestPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (appBasePath && requestPath !== appBasePath && !requestPath.startsWith(`${appBasePath}/`)) {
      response.writeHead(404).end("Not found");
      return;
    }
    pathname = appBasePath
      ? requestPath === appBasePath ? "/" : requestPath.slice(appBasePath.length)
      : requestPath;
    if (await handleApi(request, response, pathname)) return;
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { Allow: "GET, HEAD" }).end("Method not allowed");
      return;
    }
    await serveStatic(request, response, pathname);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      response.writeHead(404).end("Not found");
      return;
    }
    console.error(`Request failed for ${pathname || "unknown path"}.`, error);
    if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : "Server error." });
    else response.end();
  }
}).listen(port, host, () => {
  console.log(`Dailo Art available at http://localhost:${port}`);
  if (production) console.log(`Website content file: ${contentFile}`);
  else console.log("Admin editing requires ADMIN_USERNAME and ADMIN_PASSWORD environment variables.");
});
