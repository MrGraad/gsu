/* Отображение расписания выбранного курса: месяц или отдельный день. */
import { getLessons, getWeekLessons, getMonthLessons } from "../services/data-service.js";
import {
  monthFormatter, monthDayFormatter, dateFormatter, shortDateFormatter, weekdayFormatter,
  capitalize, pluralLessons, getISOWeekType, dayShortLabels
} from "../utils/date-utils.js";

function createMetaItem(symbol, text, className) {
  const item = document.createElement("div");
  item.className = `lesson-meta-item ${className}`;
  if (!text) item.classList.add("is-empty");

  const icon = document.createElement("span");
  icon.className = "meta-symbol";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = symbol;

  const value = document.createElement("span");
  value.className = "meta-value";
  value.textContent = text || "—";
  item.append(icon, value);
  return item;
}

function formatRoom(room) {
  const value = String(room || "").trim();
  if (!value) return "";
  return /^ауд\.?\s*/i.test(value) ? value : `Ауд. ${value}`;
}

function getWeekLabel(date, oddIsoWeek) {
  return getISOWeekType(date, oddIsoWeek) === "above" ? "Над чертой" : "Под чертой";
}

function createLessonCard(lesson, { showDay = false } = {}) {
  const card = document.createElement("article");
  card.className = "lesson-card";
  card.title = lesson.subject || "Занятие";
  if (showDay) {
    // Результат поиска можно открыть в его день недели.
    card.dataset.weekday = String(lesson.weekday);
    card.dataset.dayKey = lesson.dayKey;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${lesson.subject}. Перейти к ${dayShortLabels[lesson.dayKey] || lesson.dayKey}.`);
    card.title = `${lesson.subject || "Занятие"} — перейти к этому дню`;
  }

  const time = document.createElement("div");
  time.className = "lesson-time";
  time.textContent = lesson.time;

  const main = document.createElement("div");
  main.className = "lesson-main";
  const badgeParts = [];
  if (showDay) badgeParts.push(dayShortLabels[lesson.dayKey] || lesson.dayKey);
  if (lesson.sourceGroup) badgeParts.push(lesson.sourceGroup);
  if (badgeParts.length) {
    const sourceGroup = document.createElement("span");
    sourceGroup.className = "lesson-source-group";
    sourceGroup.textContent = badgeParts.join(" • ");
    main.append(sourceGroup);
  }
  const subject = document.createElement("div");
  subject.className = "lesson-subject";
  subject.textContent = lesson.subject;
  main.append(subject);

  // Аудитория и преподаватель всегда занимают свои колонки.
  // Даже если поле пустое, ячейка остаётся на месте — строки всех карточек
  // сохраняют одинаковое выравнивание.
  const room = createMetaItem("⌖", formatRoom(lesson.room), "lesson-room");
  const teacher = createMetaItem("♟", String(lesson.teacher || "").trim(), "lesson-teacher");

  card.append(time, main, room, teacher);
  return card;
}

function createMonthDayGroup(day, oddIsoWeek) {
  const group = document.createElement("section");
  group.className = "month-day-group";

  const heading = document.createElement("h3");
  heading.className = "month-day-heading";

  const title = document.createElement("span");
  title.className = "month-day-title";
  title.textContent = capitalize(monthDayFormatter.format(day.date));

  const week = document.createElement("span");
  week.className = "month-day-week";
  week.textContent = getWeekLabel(day.date, oddIsoWeek);

  heading.append(title, week);
  group.append(heading);
  day.lessons.forEach(lesson => group.append(createLessonCard(lesson)));
  return group;
}

function renderHeading({ data, date, monthDate, mode, isSearch, groupNames }) {
  const oddIsoWeek = data.weekSettings?.oddIsoWeek === "below" ? "below" : "above";
  const isoWeekType = getISOWeekType(date, oddIsoWeek);
  const weekLabel = isoWeekType === "above" ? "Над чертой" : "Под чертой";
  const isMonthMode = mode === "month";
  const facultyLabel = groupNames?.faculty ? groupNames.faculty.toLocaleUpperCase("ru-RU") : "";

  const dayTitle = document.querySelector("#dayTitle");
  const selectedDateLabel = document.querySelector("#selectedDateLabel");
  const planKicker = document.querySelector("#planKicker");
  const backToMonth = document.querySelector("#backToMonth");
  const weekTypeRow = document.querySelector(".week-type-row");
  const weekTypeLabel = document.querySelector("#weekTypeLabel");

  weekTypeLabel.textContent = weekLabel;

  if (isSearch) {
    planKicker.textContent = "ПОИСК";
    dayTitle.textContent = "Результаты поиска";
    selectedDateLabel.textContent = shortDateFormatter.format(date);
    document.querySelector("#todayLabel").textContent = [weekdayFormatter.format(date).toLocaleUpperCase("ru-RU"), facultyLabel].filter(Boolean).join(" • ");
    weekTypeRow?.classList.add("hidden");
    backToMonth?.classList.add("hidden");
    return;
  }

  if (isMonthMode) {
    const monthLabel = capitalize(monthFormatter.format(monthDate));
    planKicker.textContent = "ПЛАН НА МЕСЯЦ";
    dayTitle.textContent = monthLabel;
    selectedDateLabel.textContent = monthLabel;
    document.querySelector("#todayLabel").textContent = facultyLabel || "ВАШ УЧЕБНЫЙ ПЛАН";
    weekTypeRow?.classList.add("hidden");
    backToMonth?.classList.add("hidden");
    return;
  }

  planKicker.textContent = "ПЛАН НА ДЕНЬ";
  dayTitle.textContent = capitalize(dateFormatter.format(date));
  selectedDateLabel.textContent = shortDateFormatter.format(date);
  document.querySelector("#todayLabel").textContent = [weekdayFormatter.format(date).toLocaleUpperCase("ru-RU"), facultyLabel].filter(Boolean).join(" • ");
  weekTypeRow?.classList.remove("hidden");
  backToMonth?.classList.remove("hidden");
}

export function renderSchedule({ data, date, monthDate, mode = "day", selection, query, groupNames }) {
  const isMonthMode = mode === "month";
  const oddIsoWeek = data.weekSettings?.oddIsoWeek === "below" ? "below" : "above";
  const normalizedQuery = String(query || "").trim().toLocaleLowerCase("ru-RU");
  const isSearch = Boolean(normalizedQuery);

  renderHeading({ data, date, monthDate: monthDate || date, mode, isSearch, groupNames });

  const sourceNotice = document.querySelector("#sourceNotice");
  const list = document.querySelector("#lessonList");
  const emptyState = document.querySelector("#emptyState");
  const emptyTitle = document.querySelector("#emptyTitle");
  const emptyDescription = document.querySelector("#emptyDescription");

  if (!selection?.groupId || !selection?.course) {
    sourceNotice.classList.add("hidden");
    list.replaceChildren();
    list.classList.add("hidden");
    emptyState.classList.remove("hidden");
    emptyTitle.textContent = "Для этого факультета пока не добавлены группы";
    emptyDescription.textContent = "Для этого факультета пока не добавлены учебные группы. Можно выбрать другой факультет.";
    document.querySelector("#lessonCount").textContent = "—";
    return;
  }

  if (data.scheduleLoading) {
    sourceNotice.classList.remove("hidden");
    sourceNotice.textContent = "Загружаю расписание выбранного курса…";
    list.replaceChildren();
    list.classList.add("hidden");
    emptyState.classList.remove("hidden");
    emptyTitle.textContent = "Загрузка расписания";
    emptyDescription.textContent = "Пожалуйста, подождите.";
    document.querySelector("#lessonCount").textContent = "Загрузка…";
    return;
  }

  const dayLessons = getLessons(data, { date });
  const monthDays = isMonthMode ? getMonthLessons(data, { date: monthDate || date }) : [];
  // При активном поиске ищем по всей текущей учебной неделе,
  // а в обычном режиме показываем месяц или выбранный день.
  const searchLessons = isSearch
    ? getWeekLessons(data, { date }).filter(lesson => [lesson.subject, lesson.teacher, lesson.room, lesson.time, lesson.sourceGroup]
        .join(" ").toLocaleLowerCase("ru-RU").includes(normalizedQuery))
    : [];
  const monthCount = monthDays.reduce((total, day) => total + day.lessons.length, 0);
  const visibleCount = isSearch ? searchLessons.length : isMonthMode ? monthCount : dayLessons.length;
  const hasLessons = visibleCount > 0;

  document.querySelector("#lessonCount").textContent = `${visibleCount} ${pluralLessons(visibleCount)}`;

  if (isSearch) {
    list.replaceChildren(...searchLessons.map(lesson => createLessonCard(lesson, { showDay: true })));
  } else if (isMonthMode) {
    list.replaceChildren(...monthDays.map(day => createMonthDayGroup(day, oddIsoWeek)));
  } else {
    list.replaceChildren(...dayLessons.map(lesson => createLessonCard(lesson)));
  }
  list.classList.toggle("hidden", !hasLessons);
  emptyState.classList.toggle("hidden", hasLessons);

  if (data.scheduleError) {
    sourceNotice.classList.remove("hidden");
    sourceNotice.textContent = data.scheduleError;
    emptyTitle.textContent = "Не удалось загрузить расписание";
    emptyDescription.textContent = "Проверьте путь к файлу курса, его имя и экспорт SCHEDULE. Подробности доступны в Console (F12).";
    return;
  }

  if (isSearch) {
    sourceNotice.classList.remove("hidden");
    sourceNotice.textContent = "Поиск выполняется по всей текущей учебной неделе.";
  } else {
    sourceNotice.classList.add("hidden");
  }

  if (!hasLessons) {
    if (!data.schedule.length) {
      emptyTitle.textContent = "Расписание пока не заполнено";
      emptyDescription.textContent = "Для выбранного курса расписание пока не заполнено.";
    } else if (isSearch) {
      emptyTitle.textContent = "Ничего не найдено";
      emptyDescription.textContent = "Поиск выполняется по всей текущей учебной неделе. Измените запрос.";
    } else if (isMonthMode) {
      emptyTitle.textContent = "В этом месяце занятий нет";
      emptyDescription.textContent = "Выберите другой месяц стрелками в календаре.";
    } else {
      emptyTitle.textContent = "На этот день занятий нет";
      emptyDescription.textContent = "";
    }
  }
}
