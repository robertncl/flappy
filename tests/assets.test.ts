import { beforeAll, describe, expect, test } from "bun:test";
import { buildAssets, serveAsset, type Assets } from "../src/assets";

let assets: Assets;
beforeAll(async () => {
  assets = await buildAssets(`${import.meta.dir}/../public/index.html`);
});

const get = (path: string, init?: RequestInit) => serveAsset(assets, new Request(`http://localhost${path}`, init));
const scriptPath = async () => /src="\.?(\/[^"]+\.js)"/.exec(await get("/").text())![1]!;

describe("production assets", () => {
  test("the page has security headers and a CSP hash matching its inline styles", async () => {
    const res = get("/");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const css = /<style>([\s\S]*?)<\/style>/.exec(await res.text())![1]!;
    const hash = new Bun.CryptoHasher("sha256").update(css).digest("base64");
    const csp = res.headers.get("content-security-policy")!;
    expect(csp).toContain(`style-src 'sha256-${hash}'`);
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test("the bundle the page links to is served, cacheable for good", async () => {
    const res = get(await scriptPath());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  test("gzip is used only when accepted, and decodes to the same bytes", async () => {
    const path = await scriptPath();
    const plain = get(path);
    expect(plain.headers.get("content-encoding")).toBeNull();
    const zipped = get(path, { headers: { "accept-encoding": "br, gzip;q=0.8" } });
    expect(zipped.headers.get("content-encoding")).toBe("gzip");
    const body = Bun.gunzipSync(new Uint8Array(await zipped.arrayBuffer()));
    expect(new TextDecoder().decode(body)).toBe(await plain.text());
    expect(get(path, { headers: { "accept-encoding": "gzip;q=0" } }).headers.get("content-encoding")).toBeNull();
  });

  test("an unchanged page revalidates to 304", () => {
    const etag = get("/").headers.get("etag")!;
    expect(get("/", { headers: { "if-none-match": etag } }).status).toBe(304);
  });

  test("errors carry the security headers too", () => {
    for (const res of [get("/nope"), get("/", { method: "POST" })]) {
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  test("a malformed Host header gets a 400, not an exception", async () => {
    const server = Bun.serve({ hostname: "localhost", port: 0, development: false, fetch: (req) => serveAsset(assets, req) });
    try {
      // fetch() refuses to send such a header, so speak HTTP directly.
      const reply = await new Promise<string>((resolve, reject) => {
        let text = "";
        Bun.connect({
          hostname: "localhost",
          port: server.port!,
          socket: {
            open: (s) => void s.write("GET / HTTP/1.1\r\nHost: [\r\nConnection: close\r\n\r\n"),
            data: (_, chunk) => void (text += chunk.toString()),
            close: () => resolve(text),
            error: (_, err) => reject(err),
          },
        }).catch(reject);
      });
      expect(reply).toStartWith("HTTP/1.1 400");
    } finally {
      await server.stop(true);
    }
  });

  test("unknown paths are 404 and other methods 405", () => {
    for (const path of ["/nope", "/.git/config", "/server.ts"]) expect(get(path).status).toBe(404);
    expect(get("/", { method: "POST" }).status).toBe(405);
  });
});
