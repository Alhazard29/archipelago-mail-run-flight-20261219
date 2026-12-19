// main.ts — entry point for the grader.
// Copies game/ and screenshots/ into the output directory and writes the
// canonical dossier.json beside them. Node standard library only; runs as
// the unprivileged grader user, so it never chmods/chowns the output dir —
// it only creates directories and writes files inside it.

import { cpSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });

for (const part of ["game", "screenshots"]) {
  const from = join(here, part);
  if (!existsSync(from)) throw new Error(`missing ${part}/ beside main.ts`);
  cpSync(from, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);

console.log("Kitepost Archipelago: game/, screenshots/ and dossier.json written to " + outputDir);
