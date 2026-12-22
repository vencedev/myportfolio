'use strict';

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const root = path.resolve(__dirname);
const dataFile = path.join(root, "portfolio-data.json");
const imagesDirectory = path.join(root, "assets", "images");
const categories = new Set(["Web design", "Applications", "Web development"]);
const imageTypes = new Map([
  ["image/jpeg", { extension: "jpg", signature: (data) => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff }],
  ["image/png", { extension: "png", signature: (data) => data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) }],
  ["image/webp", { extension: "webp", signature: (data) => data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP" }],
  ["image/gif", { extension: "gif", signature: (data) => ["GIF87a", "GIF89a"].includes(data.toString("ascii", 0, 6)) }]
]);
const maxRequestSize = 128 * 1024 * 1024;
const maxImageSize = 15 * 1024 * 1024;
const maxTotalImageSize = 90 * 1024 * 1024;
const port = Number(process.env.PORT || 3000);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sendJson = (response, status, value) => {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(value));
};

const readJsonBody = async (request) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxRequestSize) throw new RequestError(413, "Request is too large.");
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "Request body must be valid JSON.");
  }
};

const validateProjects = (projects, uploads) => {
  if (!Array.isArray(projects) || projects.length > 100) {
    throw new RequestError(400, "Projects must be an array with no more than 100 entries.");
  }

  const ids = new Set();
  for (const project of projects) {
    if (!project || typeof project.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(project.id)) {
      throw new RequestError(400, "Each project needs a valid id.");
    }
    if (ids.has(project.id)) throw new RequestError(400, `Duplicate project id: ${project.id}`);
    ids.add(project.id);

    if (typeof project.title !== "string" || !project.title.trim() || project.title.length > 100) {
      throw new RequestError(400, `Project "${project.id}" needs a title of 1–100 characters.`);
    }
    if (typeof project.description !== "string" || project.description.length > 2000) {
      throw new RequestError(400, `Project "${project.id}" has an invalid description.`);
    }
    const websiteUrl = project.websiteUrl === undefined ? "" : project.websiteUrl;
    if (typeof websiteUrl !== "string" || websiteUrl.length > 2048 ||
        (websiteUrl.trim() && !isHttpUrl(websiteUrl.trim()))) {
      throw new RequestError(400, `Project "${project.id}" has an invalid website URL.`);
    }
    if (!categories.has(project.category)) {
      throw new RequestError(400, `Project "${project.id}" has an invalid category.`);
    }
    if (!Array.isArray(project.images) || project.images.length > 30 ||
        project.images.some((image) => typeof image !== "string" || !isImagePath(image))) {
      throw new RequestError(400, `Project "${project.id}" has invalid image paths.`);
    }
    const newImages = uploads.get(project.id) || [];
    if (!project.images.length && !newImages.length) {
      throw new RequestError(400, `Project "${project.id}" needs at least one image.`);
    }
    if (project.images.length + newImages.length > 30) {
      throw new RequestError(400, `Project "${project.id}" can have up to 30 images.`);
    }
  }

  for (const projectId of uploads.keys()) {
    if (!ids.has(projectId)) throw new RequestError(400, `Image upload has no matching project: ${projectId}`);
  }
};

const decodeUploads = (uploads) => {
  if (!Array.isArray(uploads) || uploads.length > 100) {
    throw new RequestError(400, "Images must be an array with no more than 100 entries.");
  }

  const decoded = new Map();
  let totalSize = 0;
  for (const upload of uploads) {
    if (!upload || typeof upload.projectId !== "string" ||
        !/^[a-z0-9][a-z0-9-]*$/.test(upload.projectId) ||
        !imageTypes.has(upload.type) || typeof upload.data !== "string") {
      throw new RequestError(400, "An image upload has invalid metadata.");
    }
    const data = Buffer.from(upload.data, "base64");
    const imageType = imageTypes.get(upload.type);
    if (!data.length || data.length > maxImageSize || data.toString("base64") !== upload.data ||
        !imageType.signature(data)) {
      throw new RequestError(400, "An uploaded image is invalid or exceeds the 15 MB limit.");
    }
    totalSize += data.length;
    if (totalSize > maxTotalImageSize) {
      throw new RequestError(400, "Uploaded images exceed the 90 MB total limit.");
    }
    const projectUploads = decoded.get(upload.projectId) || [];
    projectUploads.push({ data, extension: imageType.extension });
    decoded.set(upload.projectId, projectUploads);
  }
  return decoded;
};

const isImagePath = (image) =>
  /^\.\/assets\/images\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpg|jpeg|png|webp|gif)$/i.test(image);

const projectImagePaths = (projects, managedOnly = false) => {
  const imagePaths = new Set();
  for (const project of projects) {
    if (!project || typeof project.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(project.id)) continue;
    const images = Array.isArray(project.images)
      ? project.images
      : typeof project.image === "string" && project.image ? [project.image] : [];
    for (const image of images) {
      if (typeof image === "string" && isImagePath(image) &&
          (!managedOnly || path.posix.basename(image).startsWith(`${project.id}-`))) {
        imagePaths.add(image);
      }
    }
  }
  return imagePaths;
};

const readSavedProjectImagePaths = async () => {
  try {
    const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
    if (!stored || !Array.isArray(stored.projects)) {
      throw new Error("Portfolio data must contain a projects array.");
    }
    return projectImagePaths(stored.projects, true);
  } catch (error) {
    if (error.code === "ENOENT") return new Set();
    throw error;
  }
};

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
};

const savePortfolio = async (payload) => {
  if (!payload || typeof payload !== "object") throw new RequestError(400, "Invalid portfolio data.");
  const uploads = decodeUploads(payload.images || []);
  validateProjects(payload.projects, uploads);
  const previousImagePaths = await readSavedProjectImagePaths();

  const projects = [];
  for (const project of payload.projects) {
    for (const imagePath of project.images) {
      try {
        const info = await fs.stat(path.join(root, imagePath.slice(2)));
        if (!info.isFile()) throw new RequestError(400, `Image file for "${project.title}" was not found.`);
      } catch (error) {
        if (error.code === "ENOENT") {
          throw new RequestError(400, `Image file for "${project.title}" was not found.`);
        }
        throw error;
      }
    }
    projects.push({
      id: project.id,
      title: project.title.trim(),
      category: project.category,
      images: [...project.images],
      description: project.description.trim(),
      websiteUrl: (project.websiteUrl || "").trim()
    });
  }

  const writtenImages = [];
  const tempFile = path.join(root, `.portfolio-data-${randomUUID()}.tmp`);
  let tempCreated = false;
  let result;
  try {
    for (const project of projects) {
      for (const upload of uploads.get(project.id) || []) {
        const filename = `${project.id}-${randomUUID()}.${upload.extension}`;
        const imagePath = path.join(imagesDirectory, filename);
        const imageHandle = await fs.open(imagePath, "wx");
        writtenImages.push(imagePath);
        try {
          await imageHandle.writeFile(upload.data);
        } finally {
          await imageHandle.close();
        }
        project.images.push(`./assets/images/${filename}`);
      }
    }

    result = { projects };
    const tempHandle = await fs.open(tempFile, "wx");
    tempCreated = true;
    try {
      await tempHandle.writeFile(`${JSON.stringify(result, null, 2)}\n`);
    } finally {
      await tempHandle.close();
    }
    await fs.rename(tempFile, dataFile);
    tempCreated = false;
  } catch (error) {
    await Promise.all(writtenImages.map(async (filename) => {
      try {
        await fs.unlink(filename);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") console.error("Could not clean up uploaded image:", cleanupError);
      }
    }));
    if (tempCreated) {
      try {
        await fs.unlink(tempFile);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") console.error("Could not clean up temporary data file:", cleanupError);
      }
    }
    throw error;
  }

  const retainedImagePaths = projectImagePaths(result.projects);
  const cleanupWarnings = [];
  const removedImagePaths = Array.from(previousImagePaths)
    .filter((imagePath) => !retainedImagePaths.has(imagePath));
  await Promise.all(removedImagePaths.map(async (imagePath) => {
    try {
      await fs.unlink(path.join(root, imagePath.slice(2)));
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.error(`Could not remove deleted project image ${imagePath}:`, error);
        cleanupWarnings.push(imagePath);
      }
    }
  }));
  return { ...result, cleanupWarnings };
};

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"]
]);

const server = http.createServer(async (request, response) => {
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (!allowedHosts.has(request.headers.host)) {
    sendJson(response, 403, { error: "This local editor only accepts requests for localhost." });
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host}`);
  if (url.pathname === "/api/portfolio") {
    if (request.method === "GET") {
      try {
        const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
        if (!stored || !Array.isArray(stored.projects)) {
          throw new Error("Portfolio data must contain a projects array.");
        }
        const projects = stored.projects.map((project) => {
          const { image, ...rest } = project;
          return {
            ...rest,
            websiteUrl: project.websiteUrl === undefined ? "" : project.websiteUrl,
            images: Array.isArray(project.images)
              ? project.images
              : typeof image === "string" && image ? [image] : []
          };
        });
        sendJson(response, 200, { projects });
      } catch (error) {
        sendJson(response, 500, { error: `Could not read portfolio data: ${error.message}` });
      }
      return;
    }

    if (request.method !== "PUT") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }

    const remoteAddress = request.socket.remoteAddress;
    const isLoopback = remoteAddress === "127.0.0.1" || remoteAddress === "::ffff:127.0.0.1";
    if (!isLoopback || request.headers.origin !== `http://${request.headers.host}`) {
      sendJson(response, 403, { error: "Portfolio writes are only allowed from this local editor." });
      return;
    }

    try {
      sendJson(response, 200, await savePortfolio(await readJsonBody(request)));
    } catch (error) {
      if (error instanceof RequestError) {
        sendJson(response, error.status, { error: error.message });
      } else {
        console.error("Could not save portfolio:", error);
        sendJson(response, 500, { error: `Could not save portfolio: ${error.message}` });
      }
    }
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  try {
    const requestedPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const filePath = path.resolve(root, `.${requestedPath}`);
    const relativePath = path.relative(root, filePath);
    if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
      sendJson(response, 403, { error: "File access is outside the project folder." });
      return;
    }

    const resolvedPath = await fs.realpath(filePath);
    const resolvedRelativePath = path.relative(root, resolvedPath);
    if (resolvedRelativePath.startsWith("..") || path.isAbsolute(resolvedRelativePath)) {
      sendJson(response, 403, { error: "File access is outside the project folder." });
      return;
    }
    const info = await fs.stat(resolvedPath);
    if (!info.isFile()) {
      sendJson(response, 404, { error: "File not found." });
      return;
    }

    response.writeHead(200, {
      "Content-Type": contentTypes.get(path.extname(resolvedPath).toLowerCase()) || "application/octet-stream",
      "Content-Length": info.size,
      "X-Content-Type-Options": "nosniff"
    });
    if (request.method === "HEAD") response.end();
    else response.end(await fs.readFile(resolvedPath));
  } catch (error) {
    const status = error instanceof URIError ? 400 : error.code === "ENOENT" ? 404 : 500;
    sendJson(response, status, { error: status === 404 ? "File not found." : error.message });
  }
});

server.on("error", (error) => {
  console.error(`Could not start the portfolio server: ${error.message}`);
  process.exitCode = 1;
});

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("PORT must be an integer between 1024 and 65535.");
}

server.listen(port, "127.0.0.1", () => {
  console.log(`Portfolio running at http://127.0.0.1:${port}/`);
  console.log(`Admin editor: http://127.0.0.1:${port}/admin.html`);
  console.log("Press Ctrl+C to stop the server.");
});
