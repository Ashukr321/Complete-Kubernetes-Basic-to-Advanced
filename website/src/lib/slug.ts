/** GitHub-compatible heading ids, so links like `#5-kubernetes-architecture--core-concepts` work on GitHub and here. */
export function githubSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");
}
