/* Проверяет структуру, модули, файлы курсов и их фактическую загрузку. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const passed = [], errors = [], warnings = [];
const ok = value => passed.push(value), fail = value => errors.push(value), warn = value => warnings.push(value);
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
function walk(dir) {
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) list.push(...walk(full)); else list.push(full);
  }
  return list;
}

const required = [
  "index.html", "package.json", "docs/README.md", "docs/CHANGELOG.md", "docs/START-HERE.txt", "docs/TEST-RESULTS.md",
  "docs/CHATGPT-CONTEXT.md", "docs/ARCHITECTURE.md", "docs/PROJECT-DATA-BASELINE.md", "docs/PATCH-INSTRUCTIONS.md",
  "css/base.css", "css/desktop.css", "css/mobile.css", "css/diagnostics.css",
  "js/app.js", "js/app-config.js", "js/features/calendar.js", "js/features/groups.js", "js/features/navigation.js", "js/features/schedule.js", "js/features/search.js",
  "js/services/data-service.js", "js/utils/date-utils.js", "js/utils/route-utils.js",
  "data/faculties.js", "data/teachers.js", "data/contacts.js", "data/settings.js", "data/features.js", "data/announcements.js",
  "scripts/serve.mjs", "scripts/check-project.mjs", "scripts/check-baseline.mjs",
  "tests/data-service.test.mjs", "tests/project-structure.test.mjs", "tests/date-utils.test.mjs", "tests/route-utils.test.mjs",
  "docs/schedule-guide.md"
];
for (const item of required) fs.existsSync(path.join(root, item)) ? ok(`Есть ${item}`) : fail(`Нет обязательного файла ${item}`);

const packageJson = JSON.parse(read("package.json"));
if (packageJson.type === "module") ok("ES Modules включены"); else fail("В package.json отсутствует type=module");
if (typeof packageJson.version === "string" && /^\d+\.\d+\.\d+$/.test(packageJson.version)) {
  ok(`Версия проекта ${packageJson.version}`);
} else {
  fail(`Некорректный номер версии в package.json: ${packageJson.version}`);
}
if (packageJson.scripts?.dev && packageJson.scripts?.check && packageJson.scripts?.test) {
  ok("Команды dev/check/test определены");
} else {
  fail("Не хватает одной из команд dev/check/test");
}

const html = read("index.html");
const appConfigModule = await import(`${pathToFileURL(path.join(root, "js/app-config.js")).href}?version=${Date.now()}`);
const versionMeta = html.match(/<meta name="application-version" content="([^"]+)"/);
const htmlAssetVersions = [...html.matchAll(/(?:src|href)=["'][^"']+\?v=([^&"']+)/g)].map(match => match[1]);
const versionsMatch = appConfigModule.APP_VERSION === packageJson.version
  && versionMeta?.[1] === packageJson.version
  && htmlAssetVersions.length > 0
  && htmlAssetVersions.every(version => version === packageJson.version);
if (versionsMatch) {
  ok("Версия согласована в package.json, app-config.js, index.html и параметрах обновления ресурсов");
} else {
  fail("Версия расходится между package.json, app-config.js, index.html или параметрами обновления ресурсов");
}
const htmlIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m => m[1]));
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m => m[1]);
if (ids.length === htmlIds.size) ok("ID в index.html уникальны"); else fail("В index.html повторяются ID");
for (const [, reference] of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  if (/^(?:https?:|mailto:|#|data:|javascript:)/i.test(reference)) continue;
  const local = reference.split(/[?#]/)[0];
  if (local && !fs.existsSync(path.resolve(root, local))) fail(`index.html ссылается на отсутствующий ресурс ${local}`);
}
const moduleScripts = [...html.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/g)];
if (moduleScripts.length === 1 && moduleScripts[0][1].startsWith("./js/app.js")) ok("HTML подключает одну ES module точку входа"); else fail("Неверное подключение js/app.js");
const requiredStylesheets = [
  "css/base.css",
  "css/desktop.css",
  "css/mobile.css"
];
if (requiredStylesheets.every(file => html.includes(file))) {
  ok("HTML подключает базовые, desktop- и mobile-стили");
} else {
  fail("Не все CSS-слои подключены из index.html");
}
if ((html.match(/id="mobileSearchToggle"/g) || []).length === 1) ok("Кнопка мобильного поиска присутствует один раз"); else fail("Отсутствует или дублируется #mobileSearchToggle");
const navViews = [...html.matchAll(/<button\b([^>]*data-view=["']([^"']+)["'][^>]*)>/g)].map(match => ({ attrs: match[1], view: match[2] }));
const navNames = navViews.map(item => item.view);
if (navNames.join(",") === "schedule,teachers,announcements,about") {
  ok("Навигация расположена в согласованном порядке без списка аудиторий");
} else {
  fail(`Неверный порядок пунктов меню: ${navNames.join(", ")}`);
}
for (const view of ["teachers", "announcements"]) {
  const item = navViews.find(entry => entry.view === view);
  if (item && /\bdisabled\b/.test(item.attrs) && /aria-disabled=["']true["']/.test(item.attrs)) ok(`Раздел «${view}» отображается, но отключён по умолчанию`);
  else fail(`Пункт «${view}» должен быть отключён по умолчанию`);
}
const navStatusCount = (html.match(/class="nav-status"/g) || []).length;
if (navStatusCount === 2) ok("Для двух закрытых разделов предусмотрены индикаторы"); else fail(`Ожидалось два индикатора закрытых разделов, найдено ${navStatusCount}`);
if (!html.includes("Аудитории</span>") && !navNames.includes("rooms")) ok("Пункт меню «Аудитории» удалён"); else fail("В меню остался пункт аудиторий");
if (!fs.existsSync(path.join(root, "data/rooms.js"))) ok("Справочник data/rooms.js удалён"); else fail("Справочник data/rooms.js должен быть удалён");
for (const file of walk(root)) {
  if (!/\.(?:md|txt)$/i.test(file)) continue;
  const relative = path.relative(root, file);
  const relNorm = relative.split(path.sep).join("/");
  const top = relative.split(path.sep)[0];
  if (top === "docs") continue;
  // Корневой README.md разрешён (лендинг репозитория GitHub).
  if (relNorm.toLowerCase() === "readme.md") continue;
  // Проектные инструкции OpenCode (агенты/skills/commands) живут в .opencode/.
  if (top === ".opencode") continue;
  fail(`Текстовая документация должна находиться в docs/: ${relative}`);
}
ok("Вся текстовая документация проекта находится в docs/ (корневой README.md и .opencode/ разрешены)");
const files = walk(root);
const jsFiles = files.filter(file => /\.(?:js|mjs)$/.test(file));
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status === 0) ok(`Синтаксис ${path.relative(root, file)}`); else fail(`Синтаксис ${path.relative(root, file)}: ${result.stderr || result.stdout}`);
  const source = fs.readFileSync(file, "utf8");
  for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'](\.{1,2}\/[^"']+)["']/g)) {
    const target = path.resolve(path.dirname(file), match[1].split(/[?#]/)[0]);
    if (!fs.existsSync(target)) fail(`${path.relative(root, file)} импортирует отсутствующий файл ${match[1]}`);
  }
}
ok(`Проверен синтаксис ${jsFiles.length} JS/MJS файлов`);

// Проверить CSS url() ресурсы.
for (const file of files.filter(file => file.endsWith(".css"))) {
  const css = fs.readFileSync(file, "utf8");
  for (const match of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    const url = match[1].trim();
    if (/^(?:https?:|data:|#)/i.test(url)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), url))) fail(`${path.relative(root, file)}: отсутствует ресурс ${url}`);
  }
}
ok("CSS-ресурсы проверены");

// Проверить дерево факультетов и наличие каждого файла курса.
let facultiesModule;
try {
  facultiesModule = await import(`${pathToFileURL(path.join(root, "data/faculties.js")).href}?check=${Date.now()}`);
  const faculties = facultiesModule.FACULTIES;
  if (!Array.isArray(faculties) || !faculties.length) fail("FACULTIES должен быть непустым массивом");
  else {
    const expectedNames = [
      "Биологический факультет",
      "Геолого-географический факультет",
      "Факультет истории и межкультурных коммуникаций",
      "Факультет иностранных языков",
      "Факультет математики и технологий программирования",
      "Факультет психологии и педагогики",
      "Факультет физики и информационных технологий",
      "Факультет физической культуры",
      "Филологический факультет",
      "Экономический факультет",
      "Юридический факультет"
    ];
    const presentNames = faculties.map(item => item.name);
    const missingNames = expectedNames.filter(name => !presentNames.includes(name));
    if (missingNames.length) fail(`Не найдены обязательные факультеты: ${missingNames.join(", ")}`);
    else ok(`Загружены все ${expectedNames.length} обязательных факультетов`);
    // Дополнительные факультеты допустимы: утверждённый список должен идти первым.
    if (JSON.stringify(presentNames.slice(0, expectedNames.length)) === JSON.stringify(expectedNames)) {
      ok("Названия и порядок утверждённых факультетов сохранены");
    } else {
      fail("Порядок утверждённых факультетов изменён");
    }

    for (const faculty of faculties) {
      const facultyDir = path.join(root, "data/schedule", faculty.id);
      if (!fs.existsSync(facultyDir)) fail(`Нет папки факультета data/schedule/${faculty.id}`);
      if (!faculty.groups.length) {
        for (let course = 1; course <= 4; course++) {
          const rel = `data/schedule/${faculty.id}/group-template/course-${course}.js`;
          if (fs.existsSync(path.join(root, rel))) ok(`Есть шаблон ${rel}`);
          else fail(`Не найден шаблон ${rel}`);
        }
      }
      for (const group of faculty.groups || []) {
        const invalidCourses = !Array.isArray(group.courses)
          || !group.courses.length
          || group.courses.some(course => !Number.isInteger(course) || course < 1 || course > 4)
          || new Set(group.courses).size !== group.courses.length;
        if (invalidCourses) {
          fail(`Группа ${faculty.id}/${group.id} должна иметь непустой список уникальных курсов от 1 до 4`);
        }
        for (const course of group.courses || []) {
          const rel = `data/schedule/${faculty.id}/${group.id}/course-${course}.js`;
          if (fs.existsSync(path.join(root, rel))) ok(`Есть файл курса ${rel}`); else fail(`Не найден файл курса ${rel}`);
        }
      }
    }
  }
} catch (error) { fail(`Не удалось импортировать faculties.js: ${error.message}`); }

if (fs.existsSync(path.join(root, "data/schedule.js"))) warn("Найден старый data/schedule.js. Он не используется и может вводить в заблуждение; удалите его.");

const navigationSource = read("js/features/navigation.js");
if (navigationSource.includes('makeRow("Версия", APP_VERSION)') && !navigationSource.includes("модульная версия сайта")) ok("В разделе «О нас» показывается только номер версии");
else fail("В разделе «О нас» осталась лишняя подпись к версии");
const scheduleSource = read("js/features/schedule.js");
if (scheduleSource.includes('textContent = weekLabel') && !scheduleSource.includes("getISOWeekNumber")) ok("В интерфейсе показывается только тип недели без её номера");
else fail("В интерфейсе не удалён номер ISO-недели");
const groupSource = read("js/features/groups.js");
if (groupSource.includes("— скоро")) ok("Пустые факультеты получают отметку «— скоро» автоматически");
else fail("Не найдена автоматическая отметка «— скоро» для факультетов без групп");

// Runtime: те же loader-функции, что используются страницей.
try {
  globalThis.window = { location: { href: "http://127.0.0.1:5500/" } };
  const service = await import(`${pathToFileURL(path.join(root, "js/services/data-service.js")).href}?check=${Date.now()}`);
  const data = await service.loadAppData();
  if (data.faculties.length) ok(`Загрузились факультеты: ${data.faculties.length}`); else fail("Нет корректных факультетов");
  if (data.errors.length) data.errors.forEach(issue => fail(`${issue.file}: ${issue.message}`)); else ok("Справочники прошли runtime-проверку");
  if (data.contacts.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contacts.email)) ok("Контактная почта имеет корректный формат");
  else fail(`Неверная контактная почта: ${data.contacts.email || "не указана"}`);
  if (data.contacts.telegramChannels.length > 0) ok(`Загружены Telegram-ссылки: ${data.contacts.telegramChannels.length}`);
  else fail("В data/contacts.js не задан ни один Telegram-канал");
  if (typeof data.features?.teachersEnabled === "boolean" && typeof data.features?.announcementsEnabled === "boolean") {
    ok("Настройки доступности разделов имеют логические значения");
  } else {
    fail("teachersEnabled и announcementsEnabled должны иметь значения true или false");
  }
  if (!Object.hasOwn(data, "rooms")) ok("Загрузка не зависит от справочника аудиторий"); else fail("В объекте данных остался удалённый справочник аудиторий");
  let loadedScheduleLessonCount = 0;
  let loadedScheduleFileCount = 0;
  for (const faculty of data.faculties) for (const group of faculty.groups) for (const course of group.courses) {
    const result = await service.loadCourseSchedule({ facultyId: faculty.id, groupId: group.id, course }, data.faculties);
    if (result.errors.length) result.errors.forEach(issue => fail(`${issue.file}: ${issue.message}`));
    else {
      loadedScheduleFileCount += 1;
      loadedScheduleLessonCount += result.lessons.length;
      ok(`Загружен и проверен курс ${faculty.id}/${group.id}/${course} (${result.lessons.length} занятий)`);
    }
  }
  const expectedScheduleFiles = data.faculties.reduce(
    (total, faculty) => total + faculty.groups.reduce((groupTotal, group) => groupTotal + group.courses.length, 0),
    0
  );
  if (loadedScheduleFileCount === expectedScheduleFiles) {
    ok(`Загружены все зарегистрированные файлы курсов: ${loadedScheduleFileCount}`);
  } else {
    fail(`Ожидалось ${expectedScheduleFiles} файлов курсов, загружено ${loadedScheduleFileCount}`);
  }
  ok(`Текущее расписание содержит ${loadedScheduleLessonCount} занятий; контроль не привязан к фиксированному количеству`);

  if (["above", "below"].includes(data.weekSettings.oddIsoWeek)) {
    ok(`Настройка нечётной ISO-недели корректна: ${data.weekSettings.oddIsoWeek}`);
  } else {
    fail("oddIsoWeek должен иметь значение above или below");
  }

  const physicsGroups = data.faculties.find(item => item.id === "physics-it")?.groups || [];
  const fSubgroups = physicsGroups.filter(group => /^f-[1-5]$/.test(group.id));
  const ordinaryFGroup = physicsGroups.find(group => group.id === "f" && group.name === "Ф");
  if (fSubgroups.length === 0 && ordinaryFGroup && JSON.stringify(ordinaryFGroup.courses) === JSON.stringify([1, 2, 3, 4])) {
    ok("Сохранена одна обычная группа Ф с четырьмя курсами");
  } else {
    fail(`Проверьте структуру группы Ф; найдено старых подгрупп: ${fSubgroups.length}`);
  }
  // Поле room остаётся частью записи урока и хранится как обычная строка.
  const sample = await service.normalizeCourseSchedule({
    monday: [{ time: "10:45 – 12:20", subject: "Тест", room: "Ауд. 6-28", teacher: "Иванов И.И.", week: "top" }]
  }, { facultyId: "physics-it", groupId: "pf", course: 1 });
  if (sample.lessons[0]?.room === "Ауд. 6-28") ok("Поле room в занятии сохранено как свободный текст"); else fail("Поле room не сохранило значение занятия");
  const shortHour = await service.normalizeCourseSchedule(
    {
      monday: [
        { time: "9:00 – 10:35", subject: "Ранняя пара", week: "both" }
      ]
    },
    { facultyId: "physics-it", groupId: "as", course: 1 }
  );
  if (!shortHour.errors.length && shortHour.lessons[0]?.start === "09:00") {
    ok("Время с однозначным часом принимается и корректно нормализуется для сортировки");
  } else {
    fail("Время 9:00 – 10:35 не прошло проверку");
  }
} catch (error) { fail(`Runtime-загрузка завершилась ошибкой: ${error.stack || error.message}`); }

console.log(`\nПРОВЕРКА ПРОЕКТА v${packageJson.version}\nУспешно: ${passed.length}\nОшибок: ${errors.length}\nПредупреждений: ${warnings.length}`);
if (errors.length) { console.error("\nОШИБКИ:\n" + errors.map(item => `- ${item}`).join("\n")); process.exitCode = 1; }
else console.log("\nВсе проверки проекта пройдены.");
if (warnings.length) console.warn("\nПРЕДУПРЕЖДЕНИЯ:\n" + warnings.map(item => `- ${item}`).join("\n"));
