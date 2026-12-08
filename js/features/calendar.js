/* Календарь и выбор даты. */
import { monthFormatter, sameDate, mondayIndex, dateFromKey, toDateKey } from "../utils/date-utils.js";

export function initCalendar(onDateChange, onMonthChange) {
  const monthTitle = document.querySelector("#monthTitle");
  const calendarGrid = document.querySelector("#calendarGrid");
  const previousButton = document.querySelector("#prevMonth");
  const nextButton = document.querySelector("#nextMonth");
  let selectedDate = new Date();
  let visibleMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);

  function render() {
    const year = visibleMonth.getFullYear(), month = visibleMonth.getMonth();
    monthTitle.textContent = monthFormatter.format(visibleMonth);
    const firstDay = new Date(year, month, 1);
    const offset = mondayIndex(firstDay.getDay());
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const previousMonthDays = new Date(year, month, 0).getDate();
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < 42; index += 1) {
      let day, date, isMuted = false;
      if (index < offset) {
        day = previousMonthDays - offset + index + 1;
        date = new Date(year, month - 1, day); isMuted = true;
      } else if (index >= offset + daysInMonth) {
        day = index - offset - daysInMonth + 1;
        date = new Date(year, month + 1, day); isMuted = true;
      } else {
        day = index - offset + 1; date = new Date(year, month, day);
      }
      const button = document.createElement("button");
      button.type = "button"; button.className = "day-cell"; button.textContent = String(day);
      button.dataset.date = toDateKey(date);
      button.setAttribute("aria-label", new Intl.DateTimeFormat("ru-RU", { dateStyle: "full" }).format(date));
      if (isMuted) button.classList.add("muted");
      button.classList.toggle("selected", sameDate(date, selectedDate));
      button.setAttribute("aria-pressed", sameDate(date, selectedDate) ? "true" : "false");
      if (sameDate(date, new Date())) button.classList.add("today");
      fragment.append(button);
    }
    calendarGrid.replaceChildren(fragment);
  }

  function setSelectedDate(date, { notify = true } = {}) {
    selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    visibleMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    render();
    if (notify) onDateChange(selectedDate);
  }

  function selectDate(date) {
    setSelectedDate(date);
  }

  function setVisibleMonth(date) {
    visibleMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    render();
  }

  function shiftDay(offset) {
    const next = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + offset);
    selectDate(next);
  }

  function shiftMonth(offset) {
    visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
    render();
    onMonthChange?.(new Date(visibleMonth));
  }

  calendarGrid.addEventListener("click", event => {
    const button = event.target.closest("button[data-date]");
    if (!button) return;
    selectDate(dateFromKey(button.dataset.date));
  });
  previousButton.addEventListener("click", () => shiftMonth(-1));
  nextButton.addEventListener("click", () => shiftMonth(1));

  // Невидимые в интерфейсе горячие клавиши: T — сегодня, Alt+←/→ — соседний день.
  document.addEventListener("keydown", event => {
    const activeTag = document.activeElement?.tagName;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(activeTag)) return;
    if (document.querySelector("#scheduleView")?.classList.contains("hidden")) return;
    const key = event.key;
    if (key === "t" || key === "T" || key === "т" || key === "Т") {
      event.preventDefault();
      selectDate(new Date());
      return;
    }
    if (!event.altKey) return;
    if (key === "ArrowLeft") { event.preventDefault(); shiftDay(-1); }
    if (key === "ArrowRight") { event.preventDefault(); shiftDay(1); }
  });

  render();

  return {
    getSelectedDate: () => new Date(selectedDate),
    getVisibleMonth: () => new Date(visibleMonth),
    setSelectedDate,
    setVisibleMonth
  };
}
