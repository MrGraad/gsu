/* Главная точка входа приложения. */
import { APP_VERSION } from "./app-config.js";
import { loadAppData, loadCourseSchedule } from "./services/data-service.js";
import { initCalendar } from "./features/calendar.js";
import { initGroupSelectors } from "./features/groups.js";
import { initNavigation } from "./features/navigation.js";
import { renderSchedule } from "./features/schedule.js";
import { initSearch } from "./features/search.js";
import { dateFromKey, toDateKey, mondayIndex, sameDate } from "./utils/date-utils.js";
import { buildRoute, parseRoute } from "./utils/route-utils.js";

const state = {
  selectedDate: new Date(),
  visibleMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selection: null,
  groupNames: null,
  query: "",
  data: null,
  navigation: null,
  groups: null,
  calendar: null,
  currentView: "schedule",
  courseSchedule: [],
  scheduleLoading: false,
  scheduleError: null,
  scheduleRequestId: 0
};

let routeApplying = false;
let appliedHash = "";

function getScheduleViewData() {
  return {
    ...state.data,
    schedule: state.courseSchedule,
    scheduleLoading: state.scheduleLoading,
    scheduleError: state.scheduleError
  };
}

function renderCurrentSchedule() {
  if (!state.selection || !state.groupNames || !state.data) return;
  renderSchedule({
    data: getScheduleViewData(),
    date: state.selectedDate,
    selection: state.selection,
    groupNames: state.groupNames,
    query: state.query
  });
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}

function showStartupError(error) {
  console.error("[Расписание] Ошибка запуска приложения:", error);
  const errorPanel = document.querySelector("#startupError");
  if (!errorPanel) return;
  errorPanel.classList.remove("hidden");
  errorPanel.textContent = `Не удалось запустить приложение. ${error?.message || error}. Проверьте Console (F12) и структуру папок проекта.`;
}

/** 3.9.11: проверка, что страница открыта внутри Telegram, а не в обычном браузере. */
function isTelegramWebApp() {
  if (window.Telegram?.WebApp) return true;
  if (/Telegram/i.test(navigator.userAgent || "")) return true;
  return Boolean(window.TelegramWebviewProxy) || /[?#&]tgWebApp/.test(window.location.href);
}

/**
 * 3.9.11: точечная загрузка Telegram Web App SDK.
 * В обычном браузере скрипт telegram.org больше не качается вообще —
 * он подключается динамически только если страница открыта внутри Telegram.
 */
function initializeTelegram() {
  if (!isTelegramWebApp()) return;
  if (document.querySelector('script[data-telegram-sdk]')) return;
  const script = document.createElement("script");
  script.src = "https://telegram.org/js/telegram-web-app.js";
  script.async = true;
  script.dataset.telegramSdk = "1";
  script.onload = () => {
    const telegram = window.Telegram?.WebApp;
    if (!telegram) return;
    try { telegram.ready(); telegram.expand(); }
    catch (error) { console.warn("[Расписание] Telegram WebApp API пока недоступен:", error); }
  };
  script.onerror = () => console.warn("[Расписание] Не удалось загрузить Telegram Web App SDK.");
  document.head.append(script);
}

/** Открывает день недели, к которому относится результат поиска. */
function openLessonDay(card) {
  const weekday = Number(card?.dataset?.weekday);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !state.calendar) return;
  const current = state.selectedDate;
  const monday = new Date(current.getFullYear(), current.getMonth(), current.getDate() - mondayIndex(current.getDay()));
  const target = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + mondayIndex(weekday));
  const searchInput = document.querySelector("#searchInput");
  if (searchInput?.value) {
    searchInput.value = "";
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
  }
  state.calendar.setSelectedDate(target);
}

async function shareCurrentView() {
  const url = window.location.href;
  const shareData = { title: document.title || "Расписание занятий", text: "Расписание занятий", url };
  if (navigator.share) {
    try { await navigator.share(shareData); return; }
    catch (error) { if (error?.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast("Ссылка скопирована.");
  } catch (error) {
    console.warn("[Расписание] Не удалось скопировать ссылку:", error);
    showToast(url);
  }
}

async function copyCurrentLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast("Ссылка скопирована.");
  } catch (error) {
    console.warn("[Расписание] Не удалось скопировать ссылку:", error);
    showToast(window.location.href);
  }
}

function getCurrentRoute() {
  return {
    view: state.currentView || "schedule",
    facultyId: state.selection?.facultyId || "",
    groupId: state.selection?.groupId || "",
    course: state.selection?.course || null,
    date: toDateKey(state.selectedDate)
  };
}

function writeRoute(hash, { push = false } = {}) {
  if (!hash || window.location.hash === hash) {
    appliedHash = hash || window.location.hash;
    return;
  }
  try {
    if (push) window.history.pushState(null, "", hash);
    else window.history.replaceState(null, "", hash);
    appliedHash = hash;
  } catch (error) {
    // Резервный путь для окружений, где History API ограничен.
    window.location.hash = hash;
    appliedHash = hash;
    console.warn("[Расписание] Не удалось обновить адрес через History API:", error);
  }
}

function syncRoute({ push = false } = {}) {
  if (routeApplying) return;
  writeRoute(buildRoute(getCurrentRoute()), { push });
}

function clearScheduleDebug() {
  if (!window.RASPISANIE_DEBUG) return;
  window.RASPISANIE_DEBUG.counts.schedule = "курс не выбран";
  window.RASPISANIE_DEBUG.sources.schedule = "";
  window.RASPISANIE_DEBUG.selectedCourse = null;
  window.RASPISANIE_DEBUG.errors = window.RASPISANIE_DEBUG.errors.filter(issue => issue.key !== "schedule");
  window.RASPISANIE_DEBUG.warnings = window.RASPISANIE_DEBUG.warnings.filter(issue => issue.key !== "schedule");
}

async function loadSelectedCourse() {
  if (!state.data) return;
  const requestId = ++state.scheduleRequestId;

  // Факультет может быть добавлен раньше его групп. В этом случае
  // не пытаемся импортировать несуществующий course-N.js.
  if (!state.selection?.groupId || !state.selection?.course) {
    state.scheduleLoading = false;
    state.scheduleError = null;
    state.courseSchedule = [];
    state.data.warnings = state.data.warnings.filter(issue => issue.key !== "schedule");
    clearScheduleDebug();
    renderCurrentSchedule();
    return;
  }

  state.scheduleLoading = true;
  state.scheduleError = null;
  state.courseSchedule = [];
  renderCurrentSchedule();

  try {
    const result = await loadCourseSchedule(state.selection, state.data.faculties);
    if (requestId !== state.scheduleRequestId) return;
    state.courseSchedule = result.lessons;
    state.scheduleError = result.errors.length
      ? result.errors.map(issue => issue.message).join(" ")
      : null;
    state.data.warnings = [...state.data.warnings.filter(issue => issue.key !== "schedule"), ...result.warnings];
    if (window.RASPISANIE_DEBUG) {
      window.RASPISANIE_DEBUG.counts.schedule = result.lessons.length;
      window.RASPISANIE_DEBUG.sources.schedule = result.source;
      window.RASPISANIE_DEBUG.selectedCourse = { ...state.selection };
      window.RASPISANIE_DEBUG.errors = [
        ...window.RASPISANIE_DEBUG.errors.filter(issue => issue.key !== "schedule"),
        ...result.errors
      ];
    }
  } catch (error) {
    if (requestId !== state.scheduleRequestId) return;
    state.scheduleError = error?.message || String(error);
    state.courseSchedule = [];
    console.error("[Расписание] Не удалось открыть файл выбранного курса:", error);
  } finally {
    if (requestId === state.scheduleRequestId) {
      state.scheduleLoading = false;
      renderCurrentSchedule();
    }
  }
}

async function applyRoute(route) {
  if (!state.data || !state.groups || !state.calendar || !state.navigation) return;
  const hasSelection = Boolean(route.facultyId || route.groupId || route.course);
  routeApplying = true;
  try {
    if (hasSelection) {
      const selection = state.groups.applySelection(route, { notify: false });
      state.selection = selection;
      state.groupNames = state.groups.getNames();
    }
    if (route.date) {
      const date = dateFromKey(route.date);
      if (!Number.isNaN(date.getTime())) {
        state.selectedDate = date;
        state.calendar.setSelectedDate(date, { notify: false });
        state.visibleMonth = state.calendar.getVisibleMonth();
      }
    } else {
      // По умолчанию показываем сегодня (маршрут без даты).
      const today = new Date();
      state.selectedDate = today;
      state.calendar.setSelectedDate(today, { notify: false });
      state.visibleMonth = state.calendar.getVisibleMonth();
    }
    state.navigation.setView(route.view);
    if (hasSelection) await loadSelectedCourse();
  } finally {
    routeApplying = false;
  }
  appliedHash = window.location.hash;
  // Если в адресе был несуществующий раздел или невалидные параметры,
  // приводим hash к фактическому состоянию приложения.
  if (window.location.hash) syncRoute();
}

function handleLocationChange() {
  if (!state.data || !state.groups || !state.calendar || !state.navigation) return;
  const hash = window.location.hash;
  if (hash === appliedHash) return;
  appliedHash = hash;
  applyRoute(parseRoute(hash));
}

async function refreshData() {
  showToast("Обновляю данные сайта…");
  try {
    state.data = await loadAppData();
    if (!state.data.faculties.length) {
      const facultyError = state.data.errors.find(item => item.key === "faculties");
      throw new Error(facultyError ? `${facultyError.file}: ${facultyError.message}` : "Список факультетов пуст.");
    }
    if (state.groups) {
      state.selection = state.groups.updateData(state.data.faculties);
      state.groupNames = state.groups.getNames();
    }
    state.navigation?.updateData(state.data);
    await loadSelectedCourse();
    syncRoute();
    showToast("Данные обновлены.");
  } catch (error) {
    console.error("[Расписание] Ошибка обновления данных:", error);
    showToast("Не удалось обновить данные. Проверьте Console (F12).");
  }
}

async function startApp() {
  try {
    state.data = await loadAppData();
    if (!state.data.faculties.length) {
      const facultyError = state.data.errors.find(item => item.key === "faculties");
      throw new Error(facultyError ? `${facultyError.file}: ${facultyError.message}` : "Не загружен список факультетов из data/faculties.js.");
    }

    state.calendar = initCalendar(
      date => {
        state.selectedDate = date;
        state.visibleMonth = new Date(date.getFullYear(), date.getMonth(), 1);
        renderCurrentSchedule();
        syncRoute({ push: true });
      },
      () => {}
    );

    state.groups = initGroupSelectors(state.data.faculties, () => {
      state.selection = state.groups.getSelection();
      state.groupNames = state.groups.getNames();
      loadSelectedCourse();
      syncRoute({ push: true });
    });
    state.selection = state.groups.getSelection();
    state.groupNames = state.groups.getNames();
    state.selectedDate = state.calendar.getSelectedDate();
    state.visibleMonth = state.calendar.getVisibleMonth();

    state.navigation = initNavigation(
      view => {
        state.currentView = view;
        if (view === "schedule") renderCurrentSchedule();
        syncRoute({ push: true });
      },
      state.data,
      () => state.selection
    );
    initSearch(
      query => { state.query = query; renderCurrentSchedule(); },
      () => state.navigation.setView("schedule")
    );

    document.querySelector("#profileButton")?.addEventListener("click", () => {
      showToast("Данный функционал пока недоступен.");
    });
    // Логотип — тоже навигация: возвращает к расписанию.
    document.querySelector(".brand")?.addEventListener("click", event => {
      event.preventDefault();
      state.navigation.setView("schedule", { focus: true });
    });



    const lessonList = document.querySelector("#lessonList");
    lessonList?.addEventListener("click", event => {
      const card = event.target.closest?.(".lesson-card[data-weekday]");
      if (card) openLessonDay(card);
    });
    lessonList?.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const card = event.target.closest?.(".lesson-card[data-weekday]");
      if (!card) return;
      event.preventDefault();
      openLessonDay(card);
    });

    // Ссылка на текущее состояние всегда находится в адресной строке.
    // Для удобства её можно скопировать или отправить без добавления кнопок в интерфейс.
    document.addEventListener("keydown", event => {
      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier || !event.altKey) return;
      if (event.code === "KeyC") { event.preventDefault(); copyCurrentLink(); }
      else if (event.code === "KeyS") { event.preventDefault(); shareCurrentView(); }
    });

    document.querySelector("#todayButton")?.addEventListener("click", () => {
      state.calendar?.setSelectedDate(new Date());
      state.navigation?.setView("schedule");
    });
    document.querySelector("#shareButton")?.addEventListener("click", () => { shareCurrentView(); });
    document.querySelector("#copyLinkButton")?.addEventListener("click", () => { copyCurrentLink(); });

    // Подсветка «сейчас идёт / далее» актуальна только для сегодняшнего дня.
    window.setInterval(() => {
      if (state.currentView !== "schedule") return;
      if (!state.calendar || !sameDate(state.selectedDate, new Date())) return;
      renderCurrentSchedule();
    }, 30000);

    window.RASPISANIE_REFRESH_DATA = refreshData;
    window.RASPISANIE_DEBUG_REFRESH = refreshData;
    window.addEventListener("hashchange", handleLocationChange);
    window.addEventListener("popstate", handleLocationChange);

    appliedHash = window.location.hash;
    const initialRoute = parseRoute(window.location.hash);
    await applyRoute(initialRoute);
    if (!initialRoute.facultyId && !initialRoute.groupId && !initialRoute.course) {
      await loadSelectedCourse();
    }
    // Фиксируем в адресе фактическое состояние, чтобы ссылкой можно было поделиться.
    syncRoute();

    console.info(`[Расписание] Приложение v${APP_VERSION} запущено.`);
    if (state.data.errors.length) console.warn("Некоторые данные требуют проверки. Откройте Console (F12).");
  } catch (error) {
    showStartupError(error);
  }
}

initializeTelegram();
window.addEventListener("load", initializeTelegram, { once: true });
startApp();
