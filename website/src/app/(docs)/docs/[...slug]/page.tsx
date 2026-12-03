import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "@/components/Markdown";
import { getDoc, getNeighbors, LANGS, loadContent, type Lang } from "@/lib/content";
import { SITE } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadContent().docs.map((d) => ({ slug: d.slug.split("/") }));
}

type Props = { params: Promise<{ slug: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = getDoc((await params).slug.join("/"));
  if (!doc) return {};
  const url = `/docs/${doc.slug}`;
  return {
    title: `${doc.title} — ${doc.category}`,
    description: doc.description,
    alternates: { canonical: url },
    openGraph: { type: "article", title: doc.title, description: doc.description, url, siteName: SITE.name },
  };
}

const MISSING: Record<Exclude<Lang, "en">, string> = {
  hinglish: "Yeh page abhi Hinglish mein available nahi hai — English version dikh raha hai.",
  hi: "यह पेज अभी हिंदी में उपलब्ध नहीं है — English version दिखाया गया है।",
};
const HTML_LANG: Record<Lang, string> = { en: "en", hinglish: "hi-Latn", hi: "hi" };

export default async function DocPage({ params }: Props) {
  const doc = getDoc((await params).slug.join("/"));
  if (!doc) notFound();
  const { prev, next } = getNeighbors(doc.slug);
  const categoryHome = loadContent().categories.find((c) => c.slug === doc.categorySlug)!.docs[0].slug;
  const missing = LANGS.filter((l) => l !== "en" && !doc.bodies[l]) as Exclude<Lang, "en">[];

  return (
    <article className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-neutral-500">
        <Link href="/" className="hover:text-neutral-900 dark:hover:text-white">
          {SITE.shortName}
        </Link>
        <ChevronRight className="size-3.5" />
        <Link href={`/docs/${categoryHome}`} className="hover:text-neutral-900 dark:hover:text-white">
          {doc.category}
        </Link>
        {doc.group && (
          <>
            <ChevronRight className="size-3.5" />
            <span>{doc.group}</span>
          </>
        )}
        <ChevronRight className="size-3.5" />
        <span className="text-neutral-800 dark:text-neutral-200">{doc.title}</span>
      </nav>

      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>

      {missing.map((l) => (
        <p
          key={l}
          data-langs={l}
          className="mt-4 rounded-lg border border-amber-300/50 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          {MISSING[l]}
        </p>
      ))}

      {LANGS.filter((l) => doc.bodies[l] !== undefined).map((l) => (
        <div
          key={l}
          lang={HTML_LANG[l]}
          data-langs={l === "en" ? ["en", ...missing].join(" ") : l}
          className="prose prose-neutral mt-6 max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-a:text-accent dark:prose-a:text-accent-soft prose-img:rounded-lg prose-code:before:content-none prose-code:after:content-none prose-code:rounded prose-code:bg-neutral-100 prose-code:px-1 prose-code:py-0.5 prose-code:font-normal dark:prose-code:bg-neutral-800"
        >
          <Markdown body={doc.bodies[l]!} />
        </div>
      ))}

      {doc.images.map((im) => (
        <figure key={im.src} className="mt-8 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={im.src} alt={im.alt} loading="lazy" className="w-full bg-white" />
          <figcaption className="border-t border-neutral-200 px-4 py-2 text-sm text-neutral-500 dark:border-neutral-800">
            {im.alt}
          </figcaption>
        </figure>
      ))}

      {doc.visualizations.map((v) => (
        <section key={v.src} className="mt-8">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{v.title}</h2>
            <a
              href={v.src}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline dark:text-accent-soft"
            >
              <Maximize2 className="size-3.5" /> Open full screen
            </a>
          </div>
          <iframe
            src={v.src}
            title={v.title}
            sandbox="allow-scripts"
            loading="lazy"
            className="h-[640px] w-full rounded-xl border border-neutral-200 bg-white dark:border-neutral-800"
          />
        </section>
      ))}

      <nav aria-label="Pagination" className="mt-12 grid gap-3 border-t border-neutral-200 pt-6 sm:grid-cols-2 dark:border-neutral-800">
        {prev ? (
          <Link
            href={`/docs/${prev.slug}`}
            className="group rounded-xl border border-neutral-200 p-4 transition-colors hover:border-accent dark:border-neutral-800"
          >
            <span className="flex items-center gap-1 text-xs text-neutral-500">
              <ChevronLeft className="size-3.5" /> Previous
            </span>
            <span className="mt-1 block font-medium group-hover:text-accent">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            href={`/docs/${next.slug}`}
            className="group rounded-xl border border-neutral-200 p-4 text-right transition-colors hover:border-accent dark:border-neutral-800"
          >
            <span className="flex items-center justify-end gap-1 text-xs text-neutral-500">
              Next <ChevronRight className="size-3.5" />
            </span>
            <span className="mt-1 block font-medium group-hover:text-accent">{next.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
