/*
 * Разбор и сборка hash-адресов приложения.
 * Формат: #schedule?faculty=physics-it&group=pf&course=1&date=2026-11-20
 * Hash выбран специально: он работает на GitHub Pages без серверных правил.
 */
import { dateFromKey, toDateKey } from "./date-utils.js";

const VIEWS = Object.freeze(["schedule", "teachers", "announcements", "about"]);
const DISPLAY_MODES = Object.freeze(["month", "day"]);
const COURSE_RE = /^[1-4]$/;

export function normalizeView(value) {
  const view = String(value || "").trim().toLowerCase();
  return VIEWS.includes(view) ? view : "schedule";
}

export function isValidDateKey(value) {
  const key = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = dateFromKey(key);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === key;
}

export function parseRoute(hash = "") {
  const raw = String(hash || "").replace(/^#/, "");
  const [pathPart = "", queryPart = ""] = raw.split("?");
  const params = new URLSearchParams(queryPart);
  const courseValue = String(params.get("course") || "").trim();
  const dateValue = String(params.get("date") || "").trim();
  const modeValue = String(params.get("mode") || "").trim().toLowerCase();
  const date = isValidDateKey(dateValue) ? dateValue : "";

  return {
    view: normalizeView(pathPart),
    facultyId: String(params.get("faculty") || "").trim(),
    groupId: String(params.get("group") || "").trim(),
    course: COURSE_RE.test(courseValue) ? Number(courseValue) : null,
    date,
    // Старые ссылки с датой открывали конкретный день; новый режим по умолчанию — месяц.
    mode: DISPLAY_MODES.includes(modeValue) ? modeValue : (date ? "day" : "month")
  };
}

export function buildRoute(route = {}) {
  const params = new URLSearchParams();
  if (route.facultyId) params.set("faculty", String(route.facultyId));
  if (route.groupId) params.set("group", String(route.groupId));
  if (route.course) params.set("course", String(route.course));
  if (DISPLAY_MODES.includes(route.mode)) params.set("mode", route.mode);
  if (route.date) params.set("date", String(route.date));
  const query = params.toString();
  return `#${normalizeView(route.view)}${query ? `?${query}` : ""}`;
}
