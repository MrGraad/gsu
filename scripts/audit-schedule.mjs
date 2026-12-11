/**
 * Audit schedule data for semantic/data-quality issues.
 * Usage: node scripts/audit-schedule.mjs
 * Exit code 1 when errors are found.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { FACULTIES } = await import(pathToFileURL(path.join(root, "data/faculties.js")).href + `?t=${Date.now()}`);
const { WEEK_SETTINGS } = await import(pathToFileURL(path.join(root, "data/settings.js")).href + `?t=${Date.now()}`);
const { loadCourseSchedule } = await import(pathToFileURL(path.join(root, "js/services/data-service.js")).href + `?t=${Date.now()}`);

const DAY_NAMES = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
const TIME_RE = /^(\d{1,2}):(\d{2})\s*[-\u2013\u2014]\s*(\d{1,2}):(\d{2})$/;
const KNOWN_SLOTS = new Set([
  "08:00-09:35","08:30-10:05","09:00-10:35","09:45-11:20","09:45-11:05","10:45-12:20","11:15-12:50",
  "12:40-14:15","13:00-14:35","13:00-14:20","14:30-15:50","14:35-16:10","14:45-16:20","16:30-18:05","16:30-17:50","18:15-19:50","18:00-19:20","19:30-20:50"
]);
const issues = [];
const add = (severity, type, where, message) => issues.push({ severity, type, where, message });
const normSpace = s => String(s ?? "").replace(/\s+/g, " ").trim();
const normKey = s => normSpace(s).toLowerCase().replace(/ё/g, "е");
const timeToMin = (h, m) => Number(h) * 60 + Number(m);
const parseTime = v => { const m = normSpace(v).match(TIME_RE); if (!m) return null; return { s: timeToMin(m[1],m[2]), e: timeToMin(m[3],m[4]), label: `${m[1].padStart(2,"0")}:${m[2]} - ${m[3].padStart(2,"0")}:${m[4]}` }; };
const overlaps = (a,b) => a.s < b.e && b.s < a.e;
const weekCompatible = (a,b) => a==="both" || b==="both" || a===b;

function walk(dir){ const out=[]; for(const e of fs.readdirSync(dir,{withFileTypes:true})){ const f=path.join(dir,e.name); if(e.isDirectory()) out.push(...walk(f)); else out.push(f);} return out; }

// Reference integrity
const facultyIds = new Set();
for (const f of FACULTIES) {
  if (!f?.id) add("error","schema","data/faculties.js","Факультет без id");
  if (facultyIds.has(f.id)) add("error","schema","data/faculties.js",`Дублирующийся id факультета: ${f.id}`);
  facultyIds.add(f.id);
  const seen = new Set();
  for (const g of (f.groups || [])) {
    if (!g?.id) add("error","schema",`data/faculties.js:${f.id}`,"Группа без id");
    if (seen.has(g.id)) add("error","schema",`data/faculties.js:${f.id}`,`Дублирующийся id группы: ${g.id}`);
    seen.add(g.id);
    const nameNorm = normKey(g.name).replace(/[^a-zа-я0-9]/g,"");
    if (/[A-Za-z]/.test(g.name||"") && /[А-Яа-яЁё]/.test(g.name||"")) add("warning","naming",`data/faculties.js:${f.id}/${g.id}`,`Смешение латиницы/кириллицы в названии группы: "${g.name}"`);
    if (!Array.isArray(g.courses) || !g.courses.length) add("warning","schema",`data/faculties.js:${f.id}/${g.id}`,"У группы нет курсов");
    for (const c of (g.courses||[])) if (![1,2,3,4].includes(c)) add("error","schema",`data/faculties.js:${f.id}/${g.id}`,`Некорректный номер курса: ${c}`);
  }
}

// schedule files
const scheduleRoot = path.join(root, "data/schedule");
const actualFiles = walk(scheduleRoot).filter(p=>p.endsWith(".js")).map(p=>path.relative(root,p).replace(/\\/g,"/"));
const referenced = new Set();
for (const f of FACULTIES) {
  if (!(f.groups||[]).length) for (let c=1;c<=4;c++) referenced.add(`data/schedule/${f.id}/group-template/course-${c}.js`);
  for (const g of (f.groups||[])) for (const c of (g.courses||[])) referenced.add(`data/schedule/${f.id}/${g.id}/course-${c}.js`);
}
for (const file of actualFiles) if (!referenced.has(file)) add("warning","orphan-file",file,"Файл есть на диске, но не подключён в data/faculties.js");
for (const ref of referenced) if (!actualFiles.includes(ref)) add("error","missing-file",ref,"Файл указан/ожидается, но отсутствует");

const allLessons = [];
let totalLessons = 0; let totalFiles = 0;
for (const f of FACULTIES) {
  for (const g of (f.groups||[])) {
    for (const c of (g.courses||[])) {
      const rel = `data/schedule/${f.id}/${g.id}/course-${c}.js`;
      if (!fs.existsSync(path.join(root,rel))) continue;
      const raw = fs.readFileSync(path.join(root,rel),"utf8");
      if (raw.includes("\uFFFD")) add("error","encoding",rel,"Битые символы кодировки (replacement char)");
      if (/\bNaN\b/.test(raw)) add("error","garbage",rel,"Найдено NaN");
      if (/\bundefined\b/.test(raw)) add("error","garbage",rel,"Найдено undefined");
      const mod = await import(pathToFileURL(path.join(root,rel)).href + `?t=${Date.now()}${Math.random()}`);
      const schedule = mod.SCHEDULE || mod.default;
      if (!schedule || typeof schedule !== "object") { add("error","structure",rel,"Нет экспорта SCHEDULE"); continue; }
      const normalized = await loadCourseSchedule({ facultyId: f.id, groupId: g.id, course: c }, FACULTIES);
      totalFiles++;
      for (const err of normalized.errors) add("error","validator",rel,err.message);
      for (const w of normalized.warnings) add("warning","validator",rel,w.message);

      const lessons = [];
      for (const day of DAY_NAMES) {
        const arr = Array.isArray(schedule[day]) ? schedule[day] : [];
        for (let i=0;i<arr.length;i++) {
          const l = arr[i] || {}; const where = `${rel} :: ${day}[${i}]`;
          const time = normSpace(l.time), subject = normSpace(l.subject), room = normSpace(l.room), teacher = normSpace(l.teacher);
          const week = normSpace(l.week).toLowerCase() || "both";
          const tm = parseTime(time);
          if (time.includes("\u2013") || time.includes("\u2014")) add("warning","format",where,`Длинное тире в time: "${time}" (нормализовать до '-')`);
          if (!subject) add("error","empty",where,"Пустой subject");
          if (!time) add("error","empty",where,"Пустое time");
          if (subject && subject.length <= 2) add("warning","suspicious",where,`Слишком короткое название предмета: "${subject}"`);
          if (!teacher) add("warning","empty",where,`Пустой teacher: "${subject}"`);
          if (!room) add("warning","empty",where,`Пустая room: "${subject}"`);
          if (!teacher && /[А-ЯЁ][а-яё]+(?:ов|ев|ёв|ин|ын|ский|цкий|ко|ук|ич|вич)\s*\.?$/i.test(subject)) add("warning","suspicious",where,`ФИО похоже попало в subject: "${subject}"`);
          if (tm) {
            const slot = `${String(Math.floor(tm.s/60)).padStart(2,"0")}:${String(tm.s%60).padStart(2,"0")}-${String(Math.floor(tm.e/60)).padStart(2,"0")}:${String(tm.e%60).padStart(2,"0")}`;
            if (!KNOWN_SLOTS.has(slot)) add("warning","time",where,`Нестандартный интервал (проверить по звонкам ГГУ): "${time}"`);
            if (tm.e <= tm.s) add("error","time",where,`Конец <= начала: "${time}"`);
          } else {
            add("error","time",where,`Некорректный формат времени: "${time}"`);
          }
          if (l.week && !["top","bottom","both"].includes(String(l.week).toLowerCase())) add("error","week",where,`Некорректное week: ${JSON.stringify(l.week)}`);
          const lesson = { where, facultyId:f.id, facultyName:f.name, groupId:g.id, groupName:g.name, course:c, day, time, subject, room, teacher, week, tm };
          lessons.push(lesson); allLessons.push(lesson); totalLessons++;
        }
      }
      // group conflicts
      for (const day of DAY_NAMES) {
        const dl = lessons.filter(x=>x.day===day && x.tm);
        for (let i=0;i<dl.length;i++) for (let j=i+1;j<dl.length;j++) {
          const a=dl[i], b=dl[j];
          if (overlaps(a.tm,b.tm) && weekCompatible(a.week,b.week)) {
            add("error","conflict-group",rel,`Накладка у группы ${g.name} курс ${c}, ${day}: "${a.subject}" (${a.tm.label}, ${a.week}) x "${b.subject}" (${b.tm.label}, ${b.week})`);
          }
        }
      }
    }
  }
}

// teacher/room conflicts across groups
function crossConflicts(keyFn, type, label) {
  const map = new Map();
  for (const l of allLessons) { const k = keyFn(l); if (!k) continue; if(!map.has(k)) map.set(k,[]); map.get(k).push(l); }
  for (const [, arr] of map) for (let i=0;i<arr.length;i++) for (let j=i+1;j<arr.length;j++) {
    const a=arr[i], b=arr[j]; if (a.day!==b.day||!a.tm||!b.tm) continue; if(!overlaps(a.tm,b.tm)||!weekCompatible(a.week,b.week)) continue;
    if (a.facultyId===b.facultyId && a.groupId===b.groupId && a.course===b.course) continue;
    add("warning",type,a.where,`Возможная накладка ${label} "${type==='conflict-teacher'?a.teacher:a.room}" ${a.day} ${a.tm.label}: (${a.facultyId}/${a.groupId}/c${a.course} "${a.subject}") x (${b.facultyId}/${b.groupId}/c${b.course} "${b.subject}")`);
  }
}
crossConflicts(l=>normKey(l.teacher), "conflict-teacher", "преподавателя");
crossConflicts(l=>normKey(l.room).replace(/^ауд\.?\s*/,'').replace(/\s+/g,''), "conflict-room", "аудитории");

const summary = {
  faculties: FACULTIES.length,
  facultiesWithGroups: FACULTIES.filter(f=>(f.groups||[]).length>0).length,
  facultiesWithoutGroups: FACULTIES.filter(f=>!(f.groups||[]).length).map(f=>f.id),
  groups: FACULTIES.reduce((s,f)=>s+(f.groups||[]).length,0),
  scheduleFiles: totalFiles,
  scheduleFilesOnDisk: actualFiles.length,
  lessons: totalLessons,
  errors: issues.filter(i=>i.severity==="error").length,
  warnings: issues.filter(i=>i.severity==="warning").length,
  weekSettings: WEEK_SETTINGS,
};
const byType = {};
for (const i of issues) byType[`${i.severity}:${i.type}`] = (byType[`${i.severity}:${i.type}`]||0)+1;

console.log(JSON.stringify({ summary, byType, issues }, null, 2));
if (summary.errors > 0) process.exitCode = 1;
