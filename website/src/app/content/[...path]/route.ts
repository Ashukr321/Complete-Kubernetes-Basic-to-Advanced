import { listAssets, readAsset } from "@/lib/content";

const TYPES: Record<string, string> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  html: "text/html; charset=utf-8",
};

// Only files listed here are served; any other path is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return listAssets().map((p) => ({ path: p.split("/") }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const rel = (await params).path.map((s) => decodeURIComponent(s)).join("/");
  if (!listAssets().includes(rel)) return new Response("Not found", { status: 404 });
  const ext = rel.split(".").pop()!.toLowerCase();
  return new Response(new Uint8Array(readAsset(rel)), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
