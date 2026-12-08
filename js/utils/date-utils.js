/* Общие функции для работы с датами и календарными неделями. */
export const monthFormatter = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric" });
export const monthDayFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "long" });
export const dateFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });
export const shortDateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit" });
export const weekdayFormatter = new Intl.DateTimeFormat("ru-RU", { weekday: "short" });
export const dayShortLabels = Object.freeze({
  sunday: "Вс",
  monday: "Пн",
  tuesday: "Вт",
  wednesday: "Ср",
  thursday: "Чт",
  friday: "Пт",
  saturday: "Сб"
});

export function sameDate(first, second) {
  return first.getFullYear() === second.getFullYear()
    && first.getMonth() === second.getMonth()
    && first.getDate() === second.getDate();
}
export function mondayIndex(jsDay) { return (jsDay + 6) % 7; }
export function dateFromKey(key) {
  const match = String(key || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return new Date(NaN);
  const [, yearValue, monthValue, dayValue] = match;
  const year = Number(yearValue), month = Number(monthValue), day = Number(dayValue);
  const build = monthIndex => {
    const date = new Date(year, monthIndex - 1, day);
    // Отсекаем перекаты вроде 31 февраля: компоненты должны совпасть.
    if (date.getFullYear() !== year || date.getMonth() !== monthIndex - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  };
  const modern = build(month);
  if (modern) return modern;
  // Совместимость с самым первым форматом ключа, где январь был месяцем 0.
  // Полностью восстановить старый 0-индексированный месяц нельзя из-за
  // неоднозначности 10 и 11, но январь встречается в старых ссылках и DOM.
  if (month === 0) return build(1) || new Date(NaN);
  return new Date(NaN);
}
export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
export function capitalize(value) { return value ? value.charAt(0).toLocaleUpperCase("ru-RU") + value.slice(1) : ""; }
export function pluralLessons(number) {
  const lastTwo = number % 100, last = number % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return "занятий";
  if (last === 1) return "занятие";
  if (last >= 2 && last <= 4) return "занятия";
  return "занятий";
}
export function getISOWeekNumber(date) {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = (utcDate.getUTCDay() + 6) % 7;
  utcDate.setUTCDate(utcDate.getUTCDate() - weekday + 3);
  const firstThursday = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 4));
  const firstWeekday = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstWeekday + 3);
  return 1 + Math.round((utcDate - firstThursday) / 604800000);
}
export function getISOWeekType(date, oddWeekType = "above") {
  const evenWeekType = oddWeekType === "above" ? "below" : "above";
  return getISOWeekNumber(date) % 2 === 1 ? oddWeekType : evenWeekType;
}
