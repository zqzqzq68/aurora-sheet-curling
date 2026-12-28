// Aurora Sheet — entrypoint. Copies the playable game and its
// screenshots into the output directory and writes the dossier the
// judge reads, using the kit's vendored library unchanged.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });
for (const name of ["game", "screenshots"]) {
  const source = join(repoDir, name);
  const target = join(outputDir, name);
  if (!existsSync(source)) {
    throw new Error(`missing ${name}/ in repository`);
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(`Aurora Sheet handed in: dossier ${dossier.length} bytes -> ${outputDir}`);
