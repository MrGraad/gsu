/* Отображение расписания: только выбранный день (без режима "месяц"). */
import { getLessons, getWeekLessons } from "../services/data-service.js";
import {
  dateFormatter, shortDateFormatter, weekdayFormatter,
  capitalize, pluralLessons, getISOWeekType, dayShortLabels, sameDate
} from "../utils/date-utils.js";

function createMetaItem(text, className) {
  const item = document.createElement("div");
  item.className = `lesson-meta-item ${className}`;
  if (!text) item.classList.add("is-empty");

  const value = document.createElement("span");
  value.className = "meta-value";
  value.textContent = text || "—";
  item.append(value);
  return item;
}

function formatRoom(room) {
  const value = String(room || "").trim();
  if (!value) return "";
  return /^ауд\.?\s*/i.test(value) ? value : `ауд. ${value}`;
}

function getWeekLabel(date, oddIsoWeek) {
  return getISOWeekType(date, oddIsoWeek) === "above" ? "Над чертой" : "Под чертой";
}

function minutesOfDay(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes();
}

function parseHm(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function getLessonStatus(lesson, nowMinutes) {
  const start = parseHm(lesson.start);
  const end = parseHm(lesson.end);
  if (start === null || end === null) return null;
  if (nowMinutes >= start && nowMinutes < end) return "current";
  if (nowMinutes < start) return "upcoming";
  return "past";
}

function createLessonCard(lesson, { showDay = false, status = null } = {}) {
  const card = document.createElement("article");
  card.className = "lesson-card";
  card.title = lesson.subject || "Занятие";
  if (status === "current") card.classList.add("is-current");
  if (status === "next") card.classList.add("is-next");
  if (showDay) {
    card.dataset.weekday = String(lesson.weekday);
    card.dataset.dayKey = lesson.dayKey;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${lesson.subject}. Перейти к ${dayShortLabels[lesson.dayKey] || lesson.dayKey}.`);
    card.title = `${lesson.subject || "Занятие"} - перейти к этому дню`;
  }

  const time = document.createElement("div");
  time.className = "lesson-time";
  time.textContent = lesson.time;
  if (status === "current" || status === "next") {
    const badge = document.createElement("span");
    badge.className = `lesson-status-badge ${status === "current" ? "is-current" : "is-next"}`;
    badge.textContent = status === "current" ? "Сейчас" : "Далее";
    time.append(badge);
  }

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

  const room = createMetaItem(formatRoom(lesson.room), "lesson-room");
  const teacher = createMetaItem(String(lesson.teacher || "").trim(), "lesson-teacher");

  card.append(time, main, room, teacher);
  return card;
}

function renderHeading({ data, date, isSearch, groupNames }) {
  const oddIsoWeek = data.weekSettings?.oddIsoWeek === "below" ? "below" : "above";
  const isoWeekType = getISOWeekType(date, oddIsoWeek);
  const weekLabel = isoWeekType === "above" ? "Над чертой" : "Под чертой";
  const facultyLabel = groupNames?.faculty ? groupNames.faculty.toLocaleUpperCase("ru-RU") : "";

  const dayTitle = document.querySelector("#dayTitle");
  const selectedDateLabel = document.querySelector("#selectedDateLabel");
  const planKicker = document.querySelector("#planKicker");
  const weekTypeRow = document.querySelector(".week-type-row");
  const weekTypeLabel = document.querySelector("#weekTypeLabel");

  weekTypeLabel.textContent = weekLabel;

  if (isSearch) {
    planKicker.textContent = "ПОИСК";
    dayTitle.textContent = "Результаты поиска";
    selectedDateLabel.textContent = shortDateFormatter.format(date);
    document.querySelector("#todayLabel").textContent = [weekdayFormatter.format(date).toLocaleUpperCase("ru-RU"), facultyLabel].filter(Boolean).join(" • ");
    weekTypeRow?.classList.add("hidden");
    return;
  }

  planKicker.textContent = "ПЛАН НА ДЕНЬ";
  dayTitle.textContent = capitalize(dateFormatter.format(date));
  selectedDateLabel.textContent = shortDateFormatter.format(date);
  document.querySelector("#todayLabel").textContent = [weekdayFormatter.format(date).toLocaleUpperCase("ru-RU"), facultyLabel].filter(Boolean).join(" • ");
  weekTypeRow?.classList.remove("hidden");
}

export function renderSchedule({ data, date, selection, query, groupNames }) {
  const oddIsoWeek = data.weekSettings?.oddIsoWeek === "below" ? "below" : "above";
  void oddIsoWeek;
  const normalizedQuery = String(query || "").trim().toLocaleLowerCase("ru-RU");
  const isSearch = Boolean(normalizedQuery);

  renderHeading({ data, date, isSearch, groupNames });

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
  // При активном поиске ищем по всей текущей учебной неделе.
  const searchLessons = isSearch
    ? getWeekLessons(data, { date }).filter(lesson => [lesson.subject, lesson.teacher, lesson.room, lesson.time, lesson.sourceGroup]
        .join(" ").toLocaleLowerCase("ru-RU").includes(normalizedQuery))
    : [];
  const visibleCount = isSearch ? searchLessons.length : dayLessons.length;
  const hasLessons = visibleCount > 0;

  document.querySelector("#lessonCount").textContent = `${visibleCount} ${pluralLessons(visibleCount)}`;

  const isTodayView = !isSearch && sameDate(date, new Date());
  const nowMinutes = minutesOfDay(new Date());
  let nextMarked = false;

  if (isSearch) {
    list.replaceChildren(...searchLessons.map(lesson => createLessonCard(lesson, { showDay: true })));
  } else {
    list.replaceChildren(...dayLessons.map(lesson => {
      let status = null;
      if (isTodayView) {
        const s = getLessonStatus(lesson, nowMinutes);
        if (s === "current") status = "current";
        else if (s === "upcoming" && !nextMarked) { status = "next"; nextMarked = true; }
      }
      return createLessonCard(lesson, { status });
    }));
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
    } else {
      emptyTitle.textContent = "На этот день занятий нет";
      emptyDescription.textContent = "";
    }
  }
}