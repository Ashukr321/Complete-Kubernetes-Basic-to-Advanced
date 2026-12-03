import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { loadContent } from "@/lib/content";
import { SITE } from "@/lib/site";

export default function Home() {
  const { categories, docs } = loadContent();
  const first = docs.find((d) => !d.slug.endsWith("/overview")) ?? docs[0];
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <p className="inline-flex rounded-full border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
        {docs.length} topics · {categories.length} categories
      </p>
      <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">{SITE.name}</h1>
      <p className="mt-4 max-w-2xl text-lg text-neutral-600 dark:text-neutral-400">
        A practical, interview-ready guide to Kubernetes: why it exists, how its architecture works, and how to deploy,
        store data, network and run apps on AWS EKS. Every lesson in English, Hinglish and हिंदी.
      </p>
      {first && (
        <Link
          href={`/docs/${first.slug}`}
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
        >
          Start reading <ArrowRight className="size-4" />
        </Link>
      )}

      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => (
          <section
            key={c.slug}
            className="rounded-xl border border-neutral-200 p-5 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:bg-neutral-900/40 dark:hover:border-neutral-700"
          >
            <h2 className="font-semibold">{c.title}</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {(c.docs.length === 1
                ? c.docs[0].headings.slice(0, 6).map((h) => ({ key: h.id, href: `/docs/${c.docs[0].slug}#${h.id}`, text: h.text.replace(/^\d+\.\s*/, "") }))
                : c.docs.slice(0, 6).map((d) => ({ key: d.slug, href: `/docs/${d.slug}`, text: d.title }))
              ).map((l) => (
                <li key={l.key}>
                  <Link
                    href={l.href}
                    className="text-neutral-600 transition-colors hover:text-accent dark:text-neutral-400 dark:hover:text-accent-soft"
                  >
                    {l.text}
                  </Link>
                </li>
              ))}
              {(c.docs.length === 1 ? c.docs[0].headings.length : c.docs.length) > 6 && (
                <li>
                  <Link href={`/docs/${c.docs[0].slug}`} className="text-xs text-neutral-500 hover:text-accent">
                    +{(c.docs.length === 1 ? c.docs[0].headings.length : c.docs.length) - 6} more
                  </Link>
                </li>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
