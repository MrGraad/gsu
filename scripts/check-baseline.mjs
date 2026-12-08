/*
 * Необязательная проверка контрольного снимка data/schedule/.
 * Не входит в npm test: владелец может свободно добавлять занятия.
 * Запуск: npm run check:baseline
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scheduleRoot = path.join(root, "data", "schedule");
const EXPECTED = "9b50daa67cc4215092a8fa1e7b31ce183c07c34e6acd54dcf242af55de8f80f8";

function walk(dir) {
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) list.push(...walk(full));
    else list.push(full);
  }
  return list;
}

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

const files = walk(scheduleRoot)
  .map(file => ({
    relative: path.relative(scheduleRoot, file).split(path.sep).join("/"),
    hash: sha256(fs.readFileSync(file))
  }))
  .sort((first, second) => first.relative.localeCompare(second.relative));

const fingerprint = sha256(files.map(file => `${file.relative}\0${file.hash}`).join("\n"));

console.log(`Файлов в data/schedule/: ${files.length}`);
console.log(`Текущий отпечаток: ${fingerprint}`);
console.log(`Эталон:            ${EXPECTED}`);

if (fingerprint === EXPECTED) {
  console.log("\nКонтрольный снимок расписания совпадает с эталоном.");
} else {
  console.error("\nКонтрольный снимок расписания отличается от эталона.");
  console.error("Если изменение данных намеренное, обновите PROJECT-DATA-BASELINE.md и константу EXPECTED.");
  process.exitCode = 1;
}
