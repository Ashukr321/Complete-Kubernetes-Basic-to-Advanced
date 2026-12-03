// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { matchAllWords } from "@/components/SearchPalette";
import { assetUrl, getDoc, IGNORED_IMAGES, listAssets, loadContent } from "@/lib/content";

const { docs, categories } = loadContent();

describe("content loader (real notes)", () => {
  it("finds categories and docs", () => {
    expect(categories.length).toBeGreaterThanOrEqual(5);
    expect(docs.length).toBeGreaterThan(5);
  });

  it("has unique, URL-safe slugs and a title for every doc", () => {
    const slugs = docs.map((d) => d.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const d of docs) {
      expect(d.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/);
      expect(d.title.trim()).not.toBe("");
    }
  });

  it("maps a README to its folder URL and returns undefined for a missing doc", () => {
    const readme = docs.find((d) => d.sourcePath === "1-Getting-Started-with-Kubernetes/README.md");
    expect(readme?.slug).toBe("getting-started-with-kubernetes");
    expect(getDoc("does/not/exist")).toBeUndefined();
  });

  it("turns the root README into an Overview page in the first category", () => {
    expect(getDoc(`${categories[0].slug}/overview`)?.title).toBe("Overview");
  });

  it("never shows the title twice (no leftover H1 in a body)", () => {
    expect(docs.filter((d) => /^\s*# /.test(d.bodies.en)).map((d) => d.slug)).toEqual([]);
  });

  it("strips the category name from interview titles", () => {
    expect(getDoc("interview-questions/when-to-use-kubernetes")?.title).toBe("When (Not) to Use Kubernetes");
  });

  it("has the key terminology glossary in three languages, linked from Getting Started", () => {
    const g = getDoc("getting-started-with-kubernetes/key-terminology")!;
    expect(g.title).toBe("Key Kubernetes Terminology");
    expect(g.bodies.hinglish).toBeTruthy();
    expect(g.bodies.hi).toBeTruthy();
    expect(getDoc("getting-started-with-kubernetes")!.bodies.en).toContain("](/docs/getting-started-with-kubernetes/key-terminology)");
  });

  it("never titles a doc 'Concept'", () => {
    expect(docs.filter((d) => d.title === "Concept")).toEqual([]);
  });

  it("loads Hinglish and Hindi versions next to English", () => {
    const d = getDoc("getting-started-with-kubernetes")!;
    expect(d.bodies.hinglish).toBeTruthy();
    expect(d.bodies.hi).toMatch(/[ऀ-ॿ]/);
    expect(docs.some((x) => /\.(hi|hinglish)\.md$/.test(x.sourcePath))).toBe(false);
  });

  it("rewrites links between notes and keeps GitHub anchors", () => {
    const overview = getDoc(`${categories[0].slug}/overview`)!;
    expect(overview.bodies.en).toContain("](/docs/getting-started-with-kubernetes)");
  });

  it("shows every repo image on at least one page", () => {
    const pages = docs.map((d) => d.bodies.en + JSON.stringify(d.images)).join("\n");
    const images = listAssets().filter((p) => /\.(svg|png|jpe?g|webp|gif)$/i.test(p) && !IGNORED_IMAGES.includes(p));
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) expect(pages, img).toContain(assetUrl(img));
  });

  it("embeds the architecture visualization", () => {
    const d = getDoc("getting-started-with-kubernetes")!;
    expect(d.visualizations.map((v) => v.src)).toContain(assetUrl("1-Getting-Started-with-Kubernetes/architecture.html"));
  });

  it("never serves files from website/, .git or .claude", () => {
    expect(listAssets().filter((p) => /^(website|\.git|\.claude)\//.test(p))).toEqual([]);
  });
});

describe("loader edge cases (temp repo)", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "notes-"));
  const w = (rel: string, body = "") => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  w("01_Intro/README.md", "# Intro\n\nSee [missing](nope.md) and [two](sub/concept.md).");
  w("01_Intro/sub/concept.md", "");
  w("01_Intro/validation.svg", "<svg/>");
  w("01_Intro/validation-vs-sanitization.md", "# Validation vs sanitization\n\nBody text that is long enough.");
  w("02_Diagrams/only/pic.png", "x");
  w("02_Diagrams/README.md", "# D");
  w("website/x.png", "x");
  const c = loadContent(root);

  it("gives an image-only folder its own page", () => {
    const page = c.docs.find((d) => d.slug === "diagrams/only");
    expect(page?.images.map((i) => i.src)).toContain(assetUrl("02_Diagrams/only/pic.png"));
  });

  it("matches images by file-name words", () => {
    const d = c.docs.find((x) => x.slug === "intro/validation-vs-sanitization");
    expect(d?.images.map((i) => i.src)).toContain(assetUrl("01_Intro/validation.svg"));
  });

  it("renders links to missing notes as plain text, empty files as a placeholder, concept.md with its folder name", () => {
    const intro = c.docs.find((d) => d.slug === "intro")!;
    expect(intro.bodies.en).toContain("See missing and [two](/docs/intro/sub/concept)");
    const concept = c.docs.find((d) => d.slug === "intro/sub/concept")!;
    expect(concept.title).toBe("Sub");
    expect(concept.group).toBe("Sub");
    expect(concept.bodies.en).toMatch(/still being written/);
  });

  it("skips the website folder", () => {
    expect(listAssets(root).some((p) => p.startsWith("website/"))).toBe(false);
  });
});

describe("search filter", () => {
  it("requires every typed word", () => {
    expect(matchAllWords("networking/overview", "service dns", ["Using DNS", "Service basics"])).toBe(1);
    expect(matchAllWords("getting-started", "cors", ["Kubernetes Overview"])).toBe(0);
  });
});
