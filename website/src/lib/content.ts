import fs from "node:fs";
import path from "node:path";

/**
 * Reads the course notes from the repo root at build time.
 * Every page is prerendered, so the server never reads these files at runtime.
 */

import type { Lang } from "./content-langs";
import { githubSlug } from "./slug";
export { LANGS, LANG_LABELS, type Lang } from "./content-langs";

export type DocImage = { src: string; alt: string };
export type Visualization = { src: string; title: string };

export type Doc = {
  slug: string; // "category/sub/file"
  title: string;
  description: string;
  category: string; // category title
  categorySlug: string;
  group?: string; // sub-folder title
  /** markdown body per language; "en" always exists */
  bodies: Partial<Record<Lang, string>> & { en: string };
  headings: { text: string; id: string }[]; // English ## headings, for the home cards
  images: DocImage[]; // auto-placed images not linked in the body
  visualizations: Visualization[];
  sourcePath: string; // repo-relative path of the English .md ("" for image-only pages)
};

export type Category = {
  slug: string;
  title: string;
  docs: Doc[];
};

/** Unrelated image files that should not be placed on any page. Ask before adding. */
export const IGNORED_IMAGES: string[] = [];

const IMAGE_EXT = /\.(svg|png|jpe?g|webp|gif)$/i;
export const ASSET_EXT = /\.(svg|png|jpe?g|webp|gif|html)$/i;
const SKIP_DIRS = new Set(["website", "node_modules", ".git", ".claude"]);
const VARIANT_RE = /\.(hinglish|hi)\.md$/i;
const CATEGORY_RE = /^(\d+)[-_](.+)$/;
const ACRONYMS = [
  "AWS", "EKS", "ECS", "AKS", "GKE", "EFS", "EBS", "CSI", "API", "DNS", "IP",
  "IAM", "VPC", "CNI", "RBAC", "HPA", "YAML", "CLI", "PV", "PVC", "K8S", "CKA", "CKAD",
];
export const EMPTY_BODY = "_This topic is still being written._";

export function contentRoot(): string {
  return process.env.CONTENT_DIR
    ? path.resolve(/*turbopackIgnore: true*/ process.env.CONTENT_DIR)
    : path.join(/*turbopackIgnore: true*/ process.cwd(), "..");
}

const toPosix = (p: string) => p.split(path.sep).join("/");

function stripNumber(name: string): string {
  const m = name.match(CATEGORY_RE);
  return m ? m[2] : name;
}

export function slugify(name: string): string {
  return stripNumber(name)
    .replace(/\.md$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function humanize(name: string): string {
  const words = stripNumber(name)
    .replace(/\.[a-z]+$/i, "")
    .split(/[-_\s]+/)
    .filter(Boolean);
  const small = new Set(["a", "an", "and", "as", "at", "for", "in", "of", "on", "or", "the", "to", "vs", "with"]);
  return words
    .map((w, i) => {
      const acro = ACRONYMS.find((a) => a === w.toUpperCase());
      if (acro) return acro;
      if (i > 0 && small.has(w.toLowerCase())) return w.toLowerCase();
      return w[0].toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function listDir(dir: string): fs.Dirent[] {
  return fs
    .readdirSync(/*turbopackIgnore: true*/ dir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith(".") && !SKIP_DIRS.has(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
}

function read(file: string): string {
  return fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8").replace(/\r\n/g, "\n");
}

/** Every image / html asset in the repo, as repo-relative posix paths. */
export function listAssets(root = contentRoot()): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of listDir(dir)) {
      const full = path.join(/*turbopackIgnore: true*/ dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (ASSET_EXT.test(e.name)) out.push(toPosix(path.relative(root, full)));
    }
  };
  walk(root);
  return out;
}

export function assetUrl(repoPath: string): string {
  return "/content/" + repoPath.split("/").map(encodeURIComponent).join("/");
}

/** Apply fn only to the parts of a markdown string that are outside fenced code blocks. */
function outsideCode(md: string, fn: (s: string) => string): string {
  return md
    .split(/(^```[\s\S]*?^```)/m)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join("");
}

function splitTitle(md: string): { h1?: string; body: string } {
  const m = md.match(/^\s*#\s+(.+?)\s*\n/);
  if (!m) return { body: md };
  return { h1: m[1].trim(), body: md.slice(m[0].length) };
}

function plain(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*_`>#|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function describe(body: string): string {
  const paragraphs = outsideCode(body, (s) => s)
    .replace(/^```[\s\S]*?^```/gm, "")
    .split(/\n\s*\n/);
  for (const p of paragraphs) {
    const t = p.trim();
    if (!t || /^(#|\||-{3}|[-*+] |\d+\. |<|```|>)/.test(t)) continue;
    const text = plain(t);
    if (text.length < 20) continue;
    return text.length > 160 ? text.slice(0, 157).replace(/\s+\S*$/, "") + "…" : text;
  }
  return "";
}

type RawDoc = {
  file: string; // absolute path of the English .md ("" for image-only)
  dir: string; // absolute folder
  slug: string;
  title: string;
  category: Category;
  group?: string;
  isReadme: boolean;
  isRootReadme?: boolean;
};

let cache: { categories: Category[]; docs: Doc[] } | null = null;

export function loadContent(root = contentRoot()): { categories: Category[]; docs: Doc[] } {
  if (cache && root === contentRoot()) return cache;

  const categories: Category[] = [];
  const raws: RawDoc[] = [];
  const mdDirs = new Set<string>();

  const titleFor = (file: string, folderName: string): string => {
    const base = path.basename(file).toLowerCase();
    if (base === "readme.md" || base === "concept.md") return humanize(folderName);
    const { h1 } = splitTitle(read(file));
    if (h1 && h1.length <= 60) return plain(h1);
    return humanize(path.basename(file));
  };

  const walk = (dir: string, cat: Category, slugBase: string, group?: string) => {
    const entries = listDir(dir);
    const mds = entries.filter((e) => e.isFile() && /\.md$/i.test(e.name) && !VARIANT_RE.test(e.name));
    const readme = mds.find((e) => e.name.toLowerCase() === "readme.md");
    const others = mds.filter((e) => e !== readme);
    const folderName = path.basename(dir);
    if (mds.length) mdDirs.add(dir);

    if (readme) {
      const file = path.join(/*turbopackIgnore: true*/ dir, readme.name);
      raws.push({ file, dir, slug: slugBase, title: titleFor(file, folderName), category: cat, group, isReadme: true });
    }
    for (const e of others) {
      const file = path.join(/*turbopackIgnore: true*/ dir, e.name);
      raws.push({
        file, dir, slug: `${slugBase}/${slugify(e.name)}`,
        title: titleFor(file, folderName), category: cat, group, isReadme: false,
      });
    }
    const hasImages = entries.some((e) => e.isFile() && IMAGE_EXT.test(e.name) && !IGNORED_IMAGES.includes(toPosix(path.relative(root, path.join(/*turbopackIgnore: true*/ dir, e.name)))));
    if (!mds.length && hasImages && slugBase !== cat.slug) {
      // image-only folder: give it a page so its diagrams still show
      raws.push({ file: "", dir, slug: slugBase, title: humanize(folderName), category: cat, group, isReadme: true });
      mdDirs.add(dir);
    }
    for (const e of entries.filter((e) => e.isDirectory())) {
      walk(path.join(/*turbopackIgnore: true*/ dir, e.name), cat, `${slugBase}/${slugify(e.name)}`, humanize(e.name));
    }
  };

  for (const e of listDir(root)) {
    if (!e.isDirectory() || !CATEGORY_RE.test(e.name)) continue;
    const cat: Category = { slug: slugify(e.name), title: humanize(e.name), docs: [] };
    categories.push(cat);
    walk(path.join(/*turbopackIgnore: true*/ root, e.name), cat, cat.slug);
  }

  const rootReadme = path.join(/*turbopackIgnore: true*/ root, "README.md");
  if (categories.length && fs.existsSync(/*turbopackIgnore: true*/ rootReadme)) {
    raws.unshift({
      file: rootReadme, dir: root, slug: `${categories[0].slug}/overview`, title: "Overview",
      category: categories[0], isReadme: false, isRootReadme: true,
    });
  }

  // map: absolute .md path -> slug, for link rewriting
  const slugByFile = new Map<string, string>();
  for (const r of raws) if (r.file) slugByFile.set(path.resolve(r.file).toLowerCase(), r.slug);

  const assets = new Set(listAssets(root));
  const linkedImages = new Set<string>();

  const resolveRel = (fromDir: string, href: string): string | null => {
    if (/^([a-z]+:|\/|#)/i.test(href)) return null;
    const clean = decodeURIComponent(href.split(/[?#]/)[0]);
    return path.resolve(fromDir, clean);
  };

  const rewrite = (md: string, fromDir: string): string =>
    outsideCode(md, (s) =>
      s
        // markdown images
        .replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(\s+"[^"]*")?\s*\)/g, (all, alt: string, href: string) => {
          const abs = resolveRel(fromDir, href);
          if (!abs) return all;
          const rel = toPosix(path.relative(root, abs));
          if (!assets.has(rel)) return all;
          linkedImages.add(rel);
          return `![${alt}](${assetUrl(rel)})`;
        })
        // raw <img src="">
        .replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (all, a: string, href: string, b: string) => {
          const abs = resolveRel(fromDir, href);
          if (!abs) return all;
          const rel = toPosix(path.relative(root, abs));
          if (!assets.has(rel)) return all;
          linkedImages.add(rel);
          return a + assetUrl(rel) + b;
        })
        // links to other notes / assets
        .replace(/(?<!!)\[([^\]]*)\]\(\s*([^)\s]+)\s*\)/g, (all, text: string, href: string) => {
          const abs = resolveRel(fromDir, href);
          if (!abs) return all;
          const hash = href.includes("#") ? "#" + href.split("#")[1] : "";
          if (/\.md$/i.test(abs)) {
            const slug = slugByFile.get(abs.toLowerCase());
            return slug ? `[${text}](/docs/${slug}${hash})` : text;
          }
          const rel = toPosix(path.relative(root, abs));
          if (assets.has(rel)) return `[${text}](${assetUrl(rel)})`;
          if (fs.existsSync(/*turbopackIgnore: true*/ abs) && fs.statSync(/*turbopackIgnore: true*/ abs).isDirectory()) {
            const slug = slugByFile.get(path.join(abs, "README.md").toLowerCase());
            if (slug) return `[${text}](/docs/${slug}${hash})`;
          }
          return text; // missing note: plain text, not a 404
        }),
    );

  const docs: Doc[] = raws.map((r) => {
    const bodies = {} as Doc["bodies"];
    let description = "";
    if (r.file) {
      const src = read(r.file);
      const { h1, body } = splitTitle(src);
      // keep a long H1 in the body (it wasn't used as the title)
      const en = h1 && h1.length > 60 && !r.isReadme ? src : body;
      bodies.en = en.trim() ? rewrite(en, r.dir) : EMPTY_BODY;
      description = describe(en);
      for (const lang of ["hinglish", "hi"] as const) {
        const vf = r.file.replace(/\.md$/i, `.${lang}.md`);
        if (fs.existsSync(/*turbopackIgnore: true*/ vf)) {
          const v = splitTitle(read(vf)).body;
          if (v.trim()) bodies[lang] = rewrite(v, r.dir);
        }
      }
    } else {
      bodies.en = "";
    }
    const visualizations: Visualization[] =
      r.isReadme && r.file
        ? listDir(r.dir)
            .filter((e) => e.isFile() && /\.html$/i.test(e.name))
            .map((e) => ({
              src: assetUrl(toPosix(path.relative(root, path.join(/*turbopackIgnore: true*/ r.dir, e.name)))),
              title: humanize(e.name),
            }))
        : [];
    const headings: Doc["headings"] = [];
    outsideCode(bodies.en, (part) => {
      for (const m of part.matchAll(/^## (.+)$/gm)) headings.push({ text: plain(m[1]), id: githubSlug(plain(m[1])) });
      return part;
    });
    // "Interview Questions: Networking" inside the "Interview Questions" category → "Networking"
    const prefix = `${r.category.title}: `;
    const title = r.title.startsWith(prefix) ? r.title.slice(prefix.length) : r.title;
    return {
      slug: r.slug,
      title,
      headings,
      description: description || `${title} — ${r.category.title}.`,
      category: r.category.title,
      categorySlug: r.category.slug,
      group: r.group,
      bodies,
      images: [],
      visualizations,
      sourcePath: r.file ? toPosix(path.relative(root, r.file)) : "",
    };
  });

  // ---- place images that no markdown links ----
  const words = (s: string) => s.toLowerCase().replace(/\.[a-z]+$/, "").split(/[^a-z0-9]+/).filter(Boolean);
  const docByDir = new Map<string, number[]>();
  raws.forEach((r, i) => {
    if (r.isRootReadme) return;
    const key = path.resolve(r.dir).toLowerCase();
    docByDir.set(key, [...(docByDir.get(key) ?? []), i]);
  });

  for (const rel of assets) {
    if (!IMAGE_EXT.test(rel) || IGNORED_IMAGES.includes(rel)) continue;
    const imgWords = words(path.posix.basename(rel));
    const alt = humanize(path.posix.basename(rel));
    const add = (i: number) => {
      if (!docs[i].images.some((im) => im.src === assetUrl(rel))) docs[i].images.push({ src: assetUrl(rel), alt });
    };
    // 1. file-name words all appear in a doc's file name (same folder tree)
    let matched = false;
    raws.forEach((r, i) => {
      if (!r.file || r.isRootReadme) return;
      const docWords = new Set(words(path.basename(r.file)));
      const imgDir = path.resolve(root, path.posix.dirname(rel)).toLowerCase();
      if (imgWords.length && imgWords.every((w) => docWords.has(w)) && imgDir.startsWith(path.resolve(r.dir).toLowerCase())) {
        add(i);
        matched = true;
      }
    });
    if (linkedImages.has(rel) || matched) continue;
    // 2. nearest doc in its folder, else nearest parent folder (README preferred)
    let dir = path.resolve(root, path.posix.dirname(rel));
    while (dir.toLowerCase().startsWith(path.resolve(root).toLowerCase())) {
      const idx = docByDir.get(dir.toLowerCase());
      if (idx?.length) {
        add(idx.find((i) => raws[i].isReadme) ?? idx[0]);
        break;
      }
      if (path.resolve(dir) === path.resolve(root)) break;
      dir = path.dirname(dir);
    }
  }

  for (const d of docs) categories.find((c) => c.slug === d.categorySlug)!.docs.push(d);
  // category order drives doc order
  const ordered = categories.flatMap((c) => c.docs);
  const result = { categories, docs: ordered };
  if (root === contentRoot()) cache = result;
  return result;
}

export function getDoc(slug: string): Doc | undefined {
  return loadContent().docs.find((d) => d.slug === slug);
}

export function getNeighbors(slug: string): { prev?: Doc; next?: Doc } {
  const { docs } = loadContent();
  const i = docs.findIndex((d) => d.slug === slug);
  return { prev: docs[i - 1], next: docs[i + 1] };
}

/** Light-weight nav data for client components. */
export type NavDoc = { slug: string; title: string; group?: string };
export type NavCategory = { slug: string; title: string; docs: NavDoc[] };
export function getNav(): NavCategory[] {
  return loadContent().categories.map((c) => ({
    slug: c.slug,
    title: c.title,
    docs: c.docs.map((d) => ({ slug: d.slug, title: d.title, group: d.group })),
  }));
}

export function readAsset(repoPath: string): Buffer {
  return fs.readFileSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ contentRoot(), repoPath));
}
