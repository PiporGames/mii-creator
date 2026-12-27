import { resolve, sep } from "node:path";

const root = resolve("public");
Bun.serve({
  hostname: "127.0.0.1",
  port: 8000,
  fetch(request) {
    const url = new URL(request.url);
    const path = resolve(root, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(root + sep)) return new Response(null, { status: 404 });
    return new Response(Bun.file(path));
  }
});
console.log("http://127.0.0.1:8000/");
