# Настройка доступности разделов

Откройте `data/features.js`:

```js
export const FEATURES = Object.freeze({
  teachersEnabled: false,
  announcementsEnabled: false
});
```

- `teachersEnabled: false` — пункт «Преподаватели» недоступен.
- `teachersEnabled: true` — пункт «Преподаватели» становится активным.
- `announcementsEnabled: false` — пункт «Объявления» недоступен.
- `announcementsEnabled: true` — пункт «Объявления» становится активным.

Порядок действий:

1. Поменяйте `false` на `true` у нужного параметра.
2. Сохраните файл (`Ctrl+S`).
3. Обновите сайт через `Ctrl+F5`.

Данные преподавателей находятся отдельно в `data/teachers.js`, объявления — в `data/announcements.js`. Включение пункта меню только открывает соответствующий раздел: содержимое нужно заполнить отдельно.

Оба параметра должны оставаться логическими значениями `true` или `false`.
