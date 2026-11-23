/* Поиск по предмету, преподавателю, аудитории и времени выбранного дня.
   На телефонах строка поиска открывается компактной кнопкой в шапке. */
export function initSearch(onSearch, onActivateSchedule) {
  const input = document.querySelector("#searchInput");
  const toggle = document.querySelector("#mobileSearchToggle");
  const topbar = document.querySelector(".topbar");

  if (!input) throw new Error("В index.html отсутствует поле #searchInput.");

  const setMobileSearchOpen = (isOpen, { focus = false } = {}) => {
    if (!topbar || !toggle) return;
    topbar.classList.toggle("search-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    toggle.setAttribute("aria-label", isOpen ? "Закрыть поиск" : "Открыть поиск");
    toggle.classList.toggle("is-open", isOpen);
    if (!isOpen) input.blur();
    if (isOpen && focus) requestAnimationFrame(() => input.focus());
  };

  toggle?.addEventListener("click", () => {
    const isOpen = topbar?.classList.contains("search-open") || false;
    setMobileSearchOpen(!isOpen, { focus: !isOpen });
  });

  input.addEventListener("input", () => {
    onActivateSchedule();
    onSearch(input.value);
  });

  document.addEventListener("keydown", event => {
    const activeTag = document.activeElement?.tagName;
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(activeTag)) {
      event.preventDefault();
      if (window.matchMedia?.("(max-width: 640px)").matches) setMobileSearchOpen(true, { focus: true });
      else input.focus();
    }

    if (event.key === "Escape") {
      if (document.activeElement === input && input.value) {
        input.value = "";
        onSearch("");
      }
      if (topbar?.classList.contains("search-open")) setMobileSearchOpen(false);
      else if (document.activeElement === input) input.blur();
    }
  });

  // Если окно расширили до desktop, строка поиска должна вернуться в шапку.
  const desktopMedia = window.matchMedia?.("(min-width: 641px)");
  desktopMedia?.addEventListener?.("change", event => {
    if (event.matches) setMobileSearchOpen(false);
  });
}
