import * as sass from "sass";
import type { BuildOutput } from "bun";

async function compile(filePaths: string[], outputDir: string) {
  const output = (await Bun.build({
    entrypoints: filePaths,
    outdir: outputDir,
    splitting: false,
    emitDCEAnnotations: true,
    minify: { identifiers: true, syntax: true, whitespace: true },
  })) as BuildOutput;
  if (output?.logs) {
    for (const log of output.logs) console.error(log);
  }
}

await compile(
  ["./src/main.ts", "./src/three.ts"],
  "./public/dist/"
);

const mainScss = sass.compile("./src/scss/main.scss");
await Bun.write("./public/dist/main.css", mainScss.css);
