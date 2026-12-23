/**
 * Multi-format client-side e-book & document importers for WordRunner.
 * Supports: EPUB, PDF, MOBI/PRC/AZW (DRM-free), FB2/FB2.ZIP, DOCX, ODT, RTF, HTML/XHTML, MD, TXT.
 * © 2026 Superdooperman
 */

export const SUPPORTED_EXTENSIONS = [
  "epub", "pdf", "mobi", "prc", "azw",
  "fb2", "fb2.zip", "docx", "odt", "rtf",
  "html", "htm", "xhtml", "md", "markdown", "txt"
];

export const FILE_INPUT_ACCEPT = [
  ".epub", ".pdf", ".mobi", ".prc", ".azw",
  ".fb2", ".zip", ".docx", ".odt", ".rtf",
  ".html", ".htm", ".xhtml", ".md", ".markdown", ".txt",
  "application/epub+zip", "application/pdf", "text/plain", "text/html", "text/markdown"
].join(",");

const HTML_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’",
  ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", bull: "•"
};

export function decodeEntities(str) {
  if (!str) return "";
  return str.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === "#") {
      const cp = code[1] === "x" || code[1] === "X"
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff) {
        try { return String.fromCodePoint(cp); } catch { return ""; }
      }
      return "";
    }
    return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, code) ? HTML_ENTITIES[code] : match;
  });
}

function stripTags(html) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function cleanTitleFromFilename(filename) {
  return String(filename || "Untitled")
    .replace(/\.fb2\.zip$/i, "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Untitled";
}

function detectExtension(filename) {
  const lower = String(filename || "").toLowerCase().trim();
  if (lower.endsWith(".fb2.zip")) return "fb2.zip";
  const dot = lower.lastIndexOf(".");
  return dot >= 0 ? lower.slice(dot + 1) : "txt";
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (typeof input === "string") return new TextEncoder().encode(input);
  throw new Error("Unsupported binary input for importer.");
}

async function resolveJSZip(opts = {}) {
  if (opts.JSZip) return opts.JSZip;
  if (typeof globalThis !== "undefined" && globalThis.JSZip) return globalThis.JSZip;
  const mod = await import("jszip");
  return mod.default || mod;
}

async function resolvePdfJs(opts = {}) {
  if (opts.pdfjsLib) return opts.pdfjsLib;
  if (typeof window !== "undefined") {
    const pdfjs = await import("../vendor/pdf.min.mjs");
    if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.mjs", import.meta.url).href;
    }
    return pdfjs;
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjs;
}

/**
 * Plain text (.txt) parser — detects Chapter/Part headings if present.
 */
export function parseTxt(text, filename = "Document.txt") {
  const normalized = String(text || "").replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n\s*\n+/).map((b) => b.replace(/\n+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);

  const chapterHeadingRe = /^(chapter|part|book|section|prologue|epilogue)\b.{0,80}$/i;
  const chapters = [];
  let current = { title: cleanTitleFromFilename(filename), paragraphs: [] };

  for (const block of blocks) {
    if (block.length <= 90 && chapterHeadingRe.test(block) && current.paragraphs.length > 0) {
      chapters.push(current);
      current = { title: block, paragraphs: [] };
    } else if (block.length <= 90 && chapterHeadingRe.test(block) && chapters.length === 0 && current.paragraphs.length === 0) {
      current.title = block;
    } else {
      current.paragraphs.push(block);
    }
  }
  if (current.paragraphs.length > 0) chapters.push(current);

  if (chapters.length === 0) {
    throw new Error("No readable text found in this file.");
  }

  return {
    title: cleanTitleFromFilename(filename),
    author: "",
    format: "TXT",
    chapters
  };
}

/**
 * Markdown (.md / .markdown) parser.
 */
export function parseMarkdown(text, filename = "Document.md") {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  let docTitle = cleanTitleFromFilename(filename);
  const chapters = [];
  let current = { title: docTitle, paragraphs: [] };
  let buf = [];
  let inCodeFence = false;

  const flushBuf = () => {
    if (buf.length === 0) return;
    const raw = buf.join(" ").trim();
    buf = [];
    if (!raw) return;
    const cleaned = raw
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^>+\s*/gm, "")
      .replace(/^[-*+]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned) current.paragraphs.push(cleaned);
  };

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) {
      buf.push(line.trim());
      continue;
    }
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushBuf();
      const heading = hMatch[2].replace(/#+$/, "").trim();
      if (hMatch[1].length === 1 && chapters.length === 0 && current.paragraphs.length === 0) {
        docTitle = heading;
        current.title = heading;
      } else {
        if (current.paragraphs.length > 0) chapters.push(current);
        current = { title: heading, paragraphs: [] };
      }
      continue;
    }
    if (line.trim() === "" || /^([-*_]){3,}\s*$/.test(line.trim())) {
      flushBuf();
    } else {
      buf.push(line.trim());
    }
  }
  flushBuf();
  if (current.paragraphs.length > 0) chapters.push(current);

  if (chapters.length === 0) {
    throw new Error("No readable text found in this Markdown file.");
  }

  return { title: docTitle, author: "", format: "MD", chapters };
}

/**
 * HTML / XHTML parser (used directly and by EPUB & MOBI).
 */
export function parseHtml(html, filename = "Document.html", defaultTitle = "") {
  const src = String(html || "");
  const titleMatch = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const docTitle = (titleMatch ? stripTags(titleMatch[1]) : "") || defaultTitle || cleanTitleFromFilename(filename);

  const bodyMatch = src.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : src;
  body = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "")
    .replace(/<!--([\s\S]*?)-->/g, "");

  // Extract headings & block elements in document order
  const blockRe = /<(h[1-3]|p|div|li|blockquote|pre|section|article|mbp:pagebreak)\b[^>]*>([\s\S]*?)<\/\1>|<mbp:pagebreak\s*\/?>/gi;
  const chapters = [];
  let current = { title: docTitle, paragraphs: [] };
  let foundBlocks = false;

  let m;
  while ((m = blockRe.exec(body)) !== null) {
    foundBlocks = true;
    const tag = (m[1] || "mbp:pagebreak").toLowerCase();
    if (tag === "mbp:pagebreak") {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
        current = { title: `Chapter ${chapters.length + 1}`, paragraphs: [] };
      }
      continue;
    }

    const inner = m[2] || "";
    // Skip wrapper divs/sections/articles that contain inner <p> or <h*> blocks so we don't duplicate text
    if ((tag === "div" || tag === "section" || tag === "article") && /<(p|h[1-3]|div|blockquote|li)\b/i.test(inner)) {
      continue;
    }

    const text = stripTags(inner.replace(/<br\s*\/?>/gi, " "));
    if (!text) continue;

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
        current = { title: text, paragraphs: [] };
      } else {
        current.title = text;
      }
    } else {
      current.paragraphs.push(text);
    }
  }

  if (current.paragraphs.length > 0) chapters.push(current);

  if (!foundBlocks || chapters.length === 0) {
    const plain = stripTags(body.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n\n"));
    if (!plain) throw new Error("No readable text found in this HTML document.");
    return {
      title: docTitle,
      author: "",
      format: "HTML",
      chapters: [{ title: docTitle, paragraphs: plain.split(/\n+/).map((s) => s.trim()).filter(Boolean) }]
    };
  }

  return { title: docTitle, author: "", format: "HTML", chapters };
}

/**
 * RTF (.rtf) parser — strips control words & destination groups cleanly.
 */
export function parseRtf(rtfText, filename = "Document.rtf") {
  const src = String(rtfText || "");
  if (!src.trim().startsWith("{\\rtf")) {
    return parseTxt(src, filename);
  }

  const skipDestinations = new Set([
    "fonttbl", "colortbl", "stylesheet", "info", "pict", "object",
    "header", "footer", "headerl", "headerr", "headerf", "footerl", "footerr", "footerf",
    "footnote", "listtable", "listoverridetable", "revtbl", "rsidtbl", "generator", "xmlnstbl"
  ]);

  let out = "";
  let i = 0;
  let depth = 0;
  let skipDepth = -1;
  let ucSkip = 1;
  const ucStack = [1];

  while (i < src.length) {
    const ch = src[i];
    if (ch === "{") {
      depth++;
      ucStack.push(ucSkip);
      // Peek for destination group like {\*\...} or {\fonttbl ...}
      const peek = src.slice(i + 1, i + 32);
      if (skipDepth < 0) {
        if (/^\\\*/.test(peek)) {
          skipDepth = depth;
        } else {
          const dm = peek.match(/^\\([a-z]+)/i);
          if (dm && skipDestinations.has(dm[1].toLowerCase())) {
            skipDepth = depth;
          }
        }
      }
      i++;
      continue;
    }
    if (ch === "}") {
      if (skipDepth === depth) skipDepth = -1;
      depth = Math.max(0, depth - 1);
      ucSkip = ucStack.pop() ?? 1;
      i++;
      continue;
    }
    if (skipDepth >= 0) {
      i++;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if (ch === "\\") {
      i++;
      if (i >= src.length) break;
      const next = src[i];
      if (next === "\\" || next === "{" || next === "}") {
        out += next;
        i++;
      } else if (next === "~") {
        out += " ";
        i++;
      } else if (next === "-" || next === "_") {
        out += "-";
        i++;
      } else if (next === "\n" || next === "\r") {
        out += "\n\n";
        i++;
      } else if (next === "'") {
        const hex = src.slice(i + 1, i + 3);
        const code = parseInt(hex, 16);
        if (Number.isFinite(code)) out += String.fromCharCode(code);
        i += 3;
      } else if (/[a-zA-Z]/.test(next)) {
        let word = "";
        while (i < src.length && /[a-zA-Z]/.test(src[i])) {
          word += src[i++];
        }
        let paramStr = "";
        if (i < src.length && (src[i] === "-" || /[0-9]/.test(src[i]))) {
          if (src[i] === "-") paramStr += src[i++];
          while (i < src.length && /[0-9]/.test(src[i])) paramStr += src[i++];
        }
        if (i < src.length && src[i] === " ") i++;

        const lw = word.toLowerCase();
        if (lw === "par" || lw === "line" || lw === "sect") out += "\n\n";
        else if (lw === "tab") out += " ";
        else if (lw === "emdash") out += "—";
        else if (lw === "endash") out += "–";
        else if (lw === "lquote") out += "‘";
        else if (lw === "rquote") out += "’";
        else if (lw === "ldblquote") out += "“";
        else if (lw === "rdblquote") out += "”";
        else if (lw === "uc" && paramStr) ucSkip = Math.max(0, parseInt(paramStr, 10) || 1);
        else if (lw === "u" && paramStr) {
          let cp = parseInt(paramStr, 10);
          if (cp < 0) cp += 65536;
          if (cp > 0 && cp <= 0x10ffff) out += String.fromCodePoint(cp);
          // Skip fallback characters
          let skipped = 0;
          while (skipped < ucSkip && i < src.length) {
            if (src[i] === "\\" && src[i + 1] === "'") { i += 4; skipped++; }
            else if (src[i] === "{" || src[i] === "}") break;
            else { i++; skipped++; }
          }
        }
      } else {
        i++;
      }
      continue;
    }

    out += ch;
    i++;
  }

  const parsed = parseTxt(out, filename);
  return { ...parsed, format: "RTF" };
}

/**
 * FictionBook (.fb2 & .fb2.zip) parser.
 */
export function parseFb2Xml(xmlText, filename = "Book.fb2") {
  const src = String(xmlText || "");
  const titleMatch = src.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/i);
  const title = (titleMatch ? stripTags(titleMatch[1]) : "") || cleanTitleFromFilename(filename);

  const authorBlock = src.match(/<author[^>]*>([\s\S]*?)<\/author>/i);
  let author = "";
  if (authorBlock) {
    const fn = authorBlock[1].match(/<first-name[^>]*>([\s\S]*?)<\/first-name>/i);
    const ln = authorBlock[1].match(/<last-name[^>]*>([\s\S]*?)<\/last-name>/i);
    author = [fn ? stripTags(fn[1]) : "", ln ? stripTags(ln[1]) : ""].filter(Boolean).join(" ");
  }

  const bodyMatch = src.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : src;

  const chapters = [];
  const sectionRe = /<section\b[^>]*>([\s\S]*?)<\/section>/gi;
  let sm;
  while ((sm = sectionRe.exec(body)) !== null) {
    const sec = sm[1];
    // Skip outer container sections that wrap inner sections
    if (/<section\b/i.test(sec)) continue;
    const secTitleMatch = sec.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const secTitle = secTitleMatch ? stripTags(secTitleMatch[1]) : `Chapter ${chapters.length + 1}`;
    const withoutTitle = sec.replace(/<title[^>]*>[\s\S]*?<\/title>/i, "");
    const paragraphs = [];
    const pRe = /<(p|v|subtitle)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let pm;
    while ((pm = pRe.exec(withoutTitle)) !== null) {
      const t = stripTags(pm[2]);
      if (t) paragraphs.push(t);
    }
    if (paragraphs.length > 0) {
      chapters.push({ title: secTitle, paragraphs });
    }
  }

  if (chapters.length === 0) {
    const paragraphs = [];
    const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let pm;
    while ((pm = pRe.exec(body)) !== null) {
      const t = stripTags(pm[1]);
      if (t) paragraphs.push(t);
    }
    if (paragraphs.length === 0) throw new Error("No readable paragraphs found in this FB2 file.");
    chapters.push({ title, paragraphs });
  }

  return { title, author, format: "FB2", chapters };
}

export async function parseFb2Zip(bytes, filename = "Book.fb2.zip", opts = {}) {
  const JSZip = await resolveJSZip(opts);
  const zip = await JSZip.loadAsync(bytes);
  const fb2Entry = Object.values(zip.files).find((f) => !f.dir && /\.fb2$/i.test(f.name));
  if (!fb2Entry) throw new Error("No .fb2 file found inside this archive.");
  const xml = await fb2Entry.async("string");
  return parseFb2Xml(xml, filename);
}

/**
 * EPUB 2 & 3 (.epub) parser using local JSZip.
 */
function resolveRelativePath(baseDir, href) {
  const cleanHref = String(href || "").split("#")[0];
  const combined = baseDir ? `${baseDir}/${cleanHref}` : cleanHref;
  const parts = combined.split("/");
  const out = [];
  for (const p of parts) {
    if (!p || p === ".") continue;
    if (p === "..") out.pop();
    else out.push(p);
  }
  return out.join("/");
}

export async function parseEpub(bytes, filename = "Book.epub", opts = {}) {
  const JSZip = await resolveJSZip(opts);
  const zip = await JSZip.loadAsync(bytes);

  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) throw new Error("Invalid EPUB: missing META-INF/container.xml.");
  const containerXml = await containerFile.async("string");
  const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  if (!rootfileMatch) throw new Error("Invalid EPUB: could not locate OPF package.");

  const opfPath = decodeURIComponent(rootfileMatch[1]);
  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error(`Invalid EPUB: OPF file not found at ${opfPath}.`);
  const opfXml = await opfFile.async("string");
  const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

  const titleMatch = opfXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
  const authorMatch = opfXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
  const title = (titleMatch ? stripTags(titleMatch[1]) : "") || cleanTitleFromFilename(filename);
  const author = authorMatch ? stripTags(authorMatch[1]) : "";

  // Parse manifest items
  const manifest = new Map();
  let navHref = null;
  let ncxHref = null;
  const itemRe = /<item\b([^>]+)\/?>/gi;
  let im;
  while ((im = itemRe.exec(opfXml)) !== null) {
    const attrs = im[1];
    const id = (attrs.match(/\bid\s*=\s*["']([^"']+)["']/i) || [])[1];
    const href = (attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
    const mediaType = (attrs.match(/\bmedia-type\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    const props = (attrs.match(/\bproperties\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    if (id && href) {
      const fullPath = resolveRelativePath(opfDir, decodeURIComponent(href));
      manifest.set(id, { id, href, fullPath, mediaType });
      if (/\bnav\b/i.test(props)) navHref = fullPath;
      if (mediaType === "application/x-dtbncx+xml" || /\.ncx$/i.test(href)) ncxHref = fullPath;
    }
  }

  // Parse TOC titles from EPUB3 Nav or EPUB2 NCX
  const tocTitles = new Map();
  if (navHref && zip.file(navHref)) {
    const navHtml = await zip.file(navHref).async("string");
    const navDir = navHref.includes("/") ? navHref.slice(0, navHref.lastIndexOf("/")) : "";
    const aRe = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let am;
    while ((am = aRe.exec(navHtml)) !== null) {
      const target = resolveRelativePath(navDir, decodeURIComponent(am[1]));
      const label = stripTags(am[2]);
      if (target && label && !tocTitles.has(target)) tocTitles.set(target, label);
    }
  }
  if (ncxHref && zip.file(ncxHref)) {
    const ncxXml = await zip.file(ncxHref).async("string");
    const ncxDir = ncxHref.includes("/") ? ncxHref.slice(0, ncxHref.lastIndexOf("/")) : "";
    const npRe = /<navPoint\b[^>]*>[\s\S]*?<text[^>]*>([\s\S]*?)<\/text>[\s\S]*?<content\b[^>]*src\s*=\s*["']([^"']+)["']/gi;
    let nm;
    while ((nm = npRe.exec(ncxXml)) !== null) {
      const label = stripTags(nm[1]);
      const target = resolveRelativePath(ncxDir, decodeURIComponent(nm[2]));
      if (target && label && !tocTitles.has(target)) tocTitles.set(target, label);
    }
  }

  // Parse spine order
  const spineIds = [];
  const spineMatch = opfXml.match(/<spine\b[^>]*>([\s\S]*?)<\/spine>/i);
  if (spineMatch) {
    const refRe = /<itemref\b[^>]*idref\s*=\s*["']([^"']+)["']/gi;
    let rm;
    while ((rm = refRe.exec(spineMatch[1])) !== null) {
      spineIds.push(rm[1]);
    }
  }

  const chapters = [];
  for (const id of spineIds) {
    const item = manifest.get(id);
    if (!item) continue;
    const entry = zip.file(item.fullPath);
    if (!entry) continue;
    const xhtml = await entry.async("string");
    try {
      const tocLabel = tocTitles.get(item.fullPath) || "";
      const parsed = parseHtml(xhtml, item.fullPath, tocLabel || `Chapter ${chapters.length + 1}`);
      for (let ci = 0; ci < parsed.chapters.length; ci++) {
        const ch = parsed.chapters[ci];
        const chTitle = (ci === 0 && tocLabel) ? tocLabel : ch.title;
        if (ch.paragraphs.length > 0) {
          chapters.push({ title: chTitle || `Chapter ${chapters.length + 1}`, paragraphs: ch.paragraphs });
        }
      }
    } catch {
      // Skip empty/cover-image-only spine pages
    }
  }

  if (chapters.length === 0) {
    throw new Error("No readable text chapters found in this EPUB.");
  }

  return { title, author, format: "EPUB", chapters };
}

/**
 * DOCX (.docx) parser using local JSZip.
 */
export async function parseDocx(bytes, filename = "Document.docx", opts = {}) {
  const JSZip = await resolveJSZip(opts);
  const zip = await JSZip.loadAsync(bytes);
  const docFile = zip.file("word/document.xml");
  if (!docFile) throw new Error("Invalid DOCX: missing word/document.xml.");
  const docXml = await docFile.async("string");

  let title = cleanTitleFromFilename(filename);
  let author = "";
  const coreFile = zip.file("docProps/core.xml");
  if (coreFile) {
    const coreXml = await coreFile.async("string");
    const tm = coreXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    const am = coreXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (tm && stripTags(tm[1])) title = stripTags(tm[1]);
    if (am && stripTags(am[1])) author = stripTags(am[1]);
  }

  const chapters = [];
  let current = { title, paragraphs: [] };
  const pRe = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi;
  let pm;
  while ((pm = pRe.exec(docXml)) !== null) {
    const inner = pm[1];
    const isHeading = /<w:pStyle\b[^>]*w:val\s*=\s*["']Heading[1-3][^"']*["']/i.test(inner);
    const texts = [];
    const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi;
    let tm;
    while ((tm = tRe.exec(inner)) !== null) {
      texts.push(decodeEntities(tm[1]));
    }
    const line = texts.join("").replace(/\s+/g, " ").trim();
    if (!line) continue;

    if (isHeading) {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
        current = { title: line, paragraphs: [] };
      } else {
        current.title = line;
      }
    } else {
      current.paragraphs.push(line);
    }
  }
  if (current.paragraphs.length > 0) chapters.push(current);

  if (chapters.length === 0) throw new Error("No readable text found in this DOCX file.");
  return { title, author, format: "DOCX", chapters };
}

/**
 * ODT (.odt) parser using local JSZip.
 */
export async function parseOdt(bytes, filename = "Document.odt", opts = {}) {
  const JSZip = await resolveJSZip(opts);
  const zip = await JSZip.loadAsync(bytes);
  const contentFile = zip.file("content.xml");
  if (!contentFile) throw new Error("Invalid ODT: missing content.xml.");
  const xml = await contentFile.async("string");

  let title = cleanTitleFromFilename(filename);
  let author = "";
  const metaFile = zip.file("meta.xml");
  if (metaFile) {
    const metaXml = await metaFile.async("string");
    const tm = metaXml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
    const am = metaXml.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i);
    if (tm && stripTags(tm[1])) title = stripTags(tm[1]);
    if (am && stripTags(am[1])) author = stripTags(am[1]);
  }

  const chapters = [];
  let current = { title, paragraphs: [] };
  const nodeRe = /<(text:h|text:p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let nm;
  while ((nm = nodeRe.exec(xml)) !== null) {
    const tag = nm[1].toLowerCase();
    const text = stripTags(nm[2].replace(/<text:s\s*\/?>/gi, " ").replace(/<text:tab\s*\/?>/gi, " "));
    if (!text) continue;
    if (tag === "text:h") {
      if (current.paragraphs.length > 0) {
        chapters.push(current);
        current = { title: text, paragraphs: [] };
      } else {
        current.title = text;
      }
    } else {
      current.paragraphs.push(text);
    }
  }
  if (current.paragraphs.length > 0) chapters.push(current);

  if (chapters.length === 0) throw new Error("No readable text found in this ODT file.");
  return { title, author, format: "ODT", chapters };
}

/**
 * PalmDOC / Mobipocket (.mobi, .prc, .azw) parser (DRM-free).
 */
function decompressPalmDocLz77(input) {
  const out = [];
  let i = 0;
  while (i < input.length) {
    const byte = input[i++];
    if (byte === 0) {
      out.push(0);
    } else if (byte >= 1 && byte <= 8) {
      for (let k = 0; k < byte && i < input.length; k++) {
        out.push(input[i++]);
      }
    } else if (byte <= 0x7f) {
      out.push(byte);
    } else if (byte <= 0xbf) {
      if (i >= input.length) break;
      const next = input[i++];
      const pair = (byte << 8) | next;
      const distance = (pair >> 3) & 0x07ff;
      const length = (pair & 0x07) + 3;
      if (distance > 0 && distance <= out.length) {
        for (let k = 0; k < length; k++) {
          out.push(out[out.length - distance]);
        }
      }
    } else {
      out.push(0x20);
      out.push(byte ^ 0x80);
    }
  }
  return new Uint8Array(out);
}

function stripMobiTrailingBytes(record, extraFlags) {
  let end = record.length;
  if (!extraFlags) return record;
  // Bits 1..15 indicate multibyte trailing entries
  for (let bit = 15; bit >= 1; bit--) {
    if (extraFlags & (1 << bit)) {
      let size = 0;
      let shift = 0;
      for (let j = end - 1; j >= Math.max(0, end - 4); j--) {
        const b = record[j];
        size |= (b & 0x7f) << shift;
        shift += 7;
        if (b & 0x80) break;
      }
      if (size > 0 && size < end) end -= size;
    }
  }
  // Bit 0 indicates multibyte char overlap count in the final byte
  if (extraFlags & 1 && end > 0) {
    const overlap = (record[end - 1] & 0x03) + 1;
    if (overlap < end) end -= overlap;
  }
  return record.subarray(0, end);
}

export function parseMobi(bytes, filename = "Book.mobi") {
  const data = toUint8Array(bytes);
  if (data.length < 86) throw new Error("Invalid MOBI/PRC/AZW file: header too short.");

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const pdbNameRaw = new TextDecoder("latin1").decode(data.subarray(0, 32)).replace(/\0.*$/, "").trim();
  const numRecords = view.getUint16(76, false);
  if (numRecords < 2 || 78 + numRecords * 8 > data.length) {
    throw new Error("Invalid MOBI/PRC/AZW file: corrupt PalmDB record table.");
  }

  const offsets = [];
  for (let r = 0; r < numRecords; r++) {
    offsets.push(view.getUint32(78 + r * 8, false));
  }

  const rec0Start = offsets[0];
  const rec0End = offsets[1] || data.length;
  if (rec0End - rec0Start < 16 || rec0End > data.length) {
    throw new Error("Invalid MOBI/PRC/AZW file: corrupt PalmDOC header.");
  }

  const rec0 = data.subarray(rec0Start, rec0End);
  const rec0View = new DataView(rec0.buffer, rec0.byteOffset, rec0.byteLength);
  const compression = rec0View.getUint16(0, false);
  const recordCount = rec0View.getUint16(8, false);
  const encryptionType = rec0View.getUint16(12, false);

  if (encryptionType !== 0) {
    throw new Error("This MOBI/AZW file is DRM-protected and cannot be opened. Please import a DRM-free copy.");
  }
  if (compression !== 1 && compression !== 2) {
    throw new Error(`Unsupported MOBI compression type (${compression}). Try converting to EPUB or importing a standard PalmDOC MOBI.`);
  }

  let encoding = "utf-8";
  let title = pdbNameRaw || cleanTitleFromFilename(filename);
  let extraFlags = 0;

  if (rec0.length >= 24) {
    const mobiMagic = new TextDecoder("ascii").decode(rec0.subarray(16, 20));
    if (mobiMagic === "MOBI") {
      const mobiHeaderLen = rec0View.getUint32(20, false);
      const textEnc = rec0View.getUint32(28, false);
      if (textEnc === 1252) encoding = "windows-1252";
      if (rec0.length >= 92) {
        const nameOff = rec0View.getUint32(84, false);
        const nameLen = rec0View.getUint32(88, false);
        if (nameOff > 0 && nameLen > 0 && nameOff + nameLen <= rec0.length) {
          const decodedName = new TextDecoder(encoding).decode(rec0.subarray(nameOff, nameOff + nameLen)).trim();
          if (decodedName) title = decodedName;
        }
      }
      if (mobiHeaderLen >= 228 && rec0.length >= 244) {
        extraFlags = rec0View.getUint32(240, false);
      }
    }
  }

  const maxTextRec = Math.min(recordCount, numRecords - 1);
  const chunks = [];
  let totalLen = 0;
  for (let r = 1; r <= maxTextRec; r++) {
    const start = offsets[r];
    const end = r + 1 < numRecords ? offsets[r + 1] : data.length;
    if (start >= end || end > data.length) continue;
    const rawRec = stripMobiTrailingBytes(data.subarray(start, end), extraFlags);
    const decodedRec = compression === 2 ? decompressPalmDocLz77(rawRec) : rawRec;
    chunks.push(decodedRec);
    totalLen += decodedRec.length;
  }

  const merged = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }

  let text;
  try {
    text = new TextDecoder(encoding).decode(merged);
  } catch {
    text = new TextDecoder("utf-8").decode(merged);
  }

  const isHtml = /<(html|body|p|div|h[1-3]|mbp:pagebreak)\b/i.test(text);
  const parsed = isHtml ? parseHtml(text, filename, title) : parseTxt(text, filename);
  return {
    title: title || parsed.title,
    author: parsed.author || "",
    format: detectExtension(filename).toUpperCase(),
    chapters: parsed.chapters
  };
}

/**
 * PDF (.pdf) parser using local pdf.js.
 */
export async function parsePdf(bytes, filename = "Document.pdf", opts = {}) {
  const pdfjs = await resolvePdfJs(opts);
  const data = toUint8Array(bytes);
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0
  });
  const pdf = await loadingTask.promise;

  let title = cleanTitleFromFilename(filename);
  let author = "";
  try {
    const meta = await pdf.getMetadata();
    if (meta?.info?.Title && String(meta.info.Title).trim()) {
      title = String(meta.info.Title).trim();
    }
    if (meta?.info?.Author && String(meta.info.Author).trim()) {
      author = String(meta.info.Author).trim();
    }
  } catch {
    // Metadata optional
  }

  const chapters = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const lines = [];
    let currentLine = "";
    let lastY = null;

    for (const item of content.items) {
      if (typeof item.str !== "string") continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      const str = item.str;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) lines.push({ y: lastY, text: currentLine.trim() });
        currentLine = str;
      } else {
        if (currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ")) {
          currentLine += " ";
        }
        currentLine += str;
      }
      if (y !== null) lastY = y;
      if (item.hasEOL) {
        if (currentLine.trim()) lines.push({ y: lastY, text: currentLine.trim() });
        currentLine = "";
        lastY = null;
      }
    }
    if (currentLine.trim()) lines.push({ y: lastY, text: currentLine.trim() });

    // Group lines into paragraphs based on vertical gap
    const paragraphs = [];
    let para = "";
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const prev = li > 0 ? lines[li - 1] : null;
      const gap = prev && prev.y !== null && line.y !== null ? Math.abs(prev.y - line.y) : 0;
      if (para && gap > 20) {
        paragraphs.push(para.replace(/\s+/g, " ").trim());
        para = line.text;
      } else {
        para = para ? `${para} ${line.text}` : line.text;
      }
    }
    if (para.trim()) paragraphs.push(para.replace(/\s+/g, " ").trim());

    if (paragraphs.length > 0) {
      chapters.push({
        title: `Page ${p}`,
        paragraphs
      });
    }
  }

  try { await pdf.destroy(); } catch {}

  if (chapters.length === 0) {
    throw new Error("No extractable text found in this PDF (it may be a scanned image PDF without embedded text).");
  }

  return { title, author, format: "PDF", chapters };
}

/**
 * Main dispatcher: import any supported File/Blob/Uint8Array/ArrayBuffer.
 */
export async function importFile(fileOrBytes, filename, opts = {}) {
  const name = filename || (fileOrBytes && fileOrBytes.name) || "Untitled.txt";
  const ext = detectExtension(name);

  let bytes;
  if (fileOrBytes && typeof fileOrBytes.arrayBuffer === "function") {
    bytes = new Uint8Array(await fileOrBytes.arrayBuffer());
  } else {
    bytes = toUint8Array(fileOrBytes);
  }

  switch (ext) {
    case "txt":
      return parseTxt(new TextDecoder("utf-8").decode(bytes), name);
    case "md":
    case "markdown":
      return parseMarkdown(new TextDecoder("utf-8").decode(bytes), name);
    case "html":
    case "htm":
    case "xhtml":
      return parseHtml(new TextDecoder("utf-8").decode(bytes), name);
    case "rtf":
      return parseRtf(new TextDecoder("latin1").decode(bytes), name);
    case "fb2":
      return parseFb2Xml(new TextDecoder("utf-8").decode(bytes), name);
    case "fb2.zip":
      return parseFb2Zip(bytes, name, opts);
    case "zip":
      // Check if it's a zipped FB2 or EPUB
      return parseFb2Zip(bytes, name, opts);
    case "epub":
      return parseEpub(bytes, name, opts);
    case "docx":
      return parseDocx(bytes, name, opts);
    case "odt":
      return parseOdt(bytes, name, opts);
    case "mobi":
    case "prc":
    case "azw":
      return parseMobi(bytes, name);
    case "pdf":
      return parsePdf(bytes, name, opts);
    default:
      throw new Error(`Unsupported file format ".${ext}". Supported: EPUB, PDF, MOBI/PRC/AZW, FB2/FB2.ZIP, DOCX, ODT, RTF, HTML, MD, TXT.`);
  }
}

export function importPastedText(title, author, text) {
  const parsed = parseTxt(text, title || "Pasted Text");
  return {
    title: String(title || "").trim() || "Pasted Text",
    author: String(author || "").trim(),
    format: "PASTE",
    chapters: parsed.chapters
  };
}
