/** Production assets: the page and its bundle, built once and served from memory. */

interface Asset {
  raw: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer>;
  etag: string;
  headers: Record<string, string>;
}

export type Assets = Map<string, Asset>;

const sha256 = (data: string | Uint8Array<ArrayBuffer>) =>
  new Bun.CryptoHasher("sha256").update(data).digest("base64");

/** Only our own bundle and the page's inline styles (allowed by hash) may load. */
function contentSecurityPolicy(html: string): string {
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => `'sha256-${sha256(m[1]!)}'`);
  return [
    "default-src 'none'",
    "script-src 'self'",
    `style-src ${styles.join(" ") || "'none'"}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Bundle the page and index the outputs by URL path. */
export async function buildAssets(entrypoint: string): Promise<Assets> {
  const build = await Bun.build({ entrypoints: [entrypoint], minify: true });
  const assets: Assets = new Map();
  for (const out of build.outputs) {
    const raw = new Uint8Array(await out.arrayBuffer());
    const isPage = out.path.endsWith(".html");
    const headers: Record<string, string> = {
      "Content-Type": out.type,
      // Bundle names carry a content hash, so only the page needs revalidating.
      "Cache-Control": isPage ? "no-cache" : "public, max-age=31536000, immutable",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      Vary: "Accept-Encoding",
    };
    if (isPage) headers["Content-Security-Policy"] = contentSecurityPolicy(new TextDecoder().decode(raw));
    assets.set(isPage ? "/" : out.path.replace(/^\.?\/?/, "/"), {
      raw,
      gzip: Bun.gzipSync(raw, { level: 9 }),
      // Weak, because the gzipped and plain bodies share it.
      etag: `W/"${sha256(raw)}"`,
      headers,
    });
  }
  return assets;
}

/** Whether an Accept-Encoding header allows gzip (`gzip;q=0` refuses it). */
function acceptsGzip(header: string | null): boolean {
  return (header ?? "").split(",").some((part) => /^\s*gzip\s*(;(?!\s*q=0(\.0*)?\s*$)|$)/i.test(part));
}

export function serveAsset(assets: Assets, req: Request): Response {
  const asset = assets.get(new URL(req.url).pathname);
  if (!asset) return new Response("Not found", { status: 404 });
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const headers = new Headers(asset.headers);
  headers.set("ETag", asset.etag);
  if (req.headers.get("if-none-match")?.includes(asset.etag)) {
    return new Response(null, { status: 304, headers });
  }
  const gzip = acceptsGzip(req.headers.get("accept-encoding"));
  if (gzip) headers.set("Content-Encoding", "gzip");
  return new Response(gzip ? asset.gzip : asset.raw, { headers });
}
