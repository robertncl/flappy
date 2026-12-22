import index from "./public/index.html";
import { buildAssets, serveAsset } from "./src/assets";

const listen = {
  // Loopback by default; set HOST=0.0.0.0 to serve other devices or a container.
  hostname: process.env.HOST || "localhost",
  port: Number(process.env.PORT) || 3000,
};

async function serveProduction() {
  const assets = await buildAssets(`${import.meta.dir}/public/index.html`);
  return Bun.serve({ ...listen, development: false, fetch: (req) => serveAsset(assets, req) });
}

// Development is opt-in only: it adds HMR, source maps and a DevTools endpoint
// that reveals the project's absolute path on disk.
const server =
  process.env.NODE_ENV === "development"
    ? Bun.serve({ ...listen, development: true, routes: { "/*": index } })
    : await serveProduction();

console.log(`Flappy Runs → ${server.url}`);
