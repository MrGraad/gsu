# Файлы расписания

Каждый файл содержит расписание одного курса одной группы.

**Путь:** `data/schedule/<facultyId>/<groupId>/course-<номер курса>.js`.

Примеры:

- `data/schedule/physics-it/pf/course-1.js`;
- `data/schedule/physics-it/as/course-2.js`.

В файле должен быть экспорт:

```js
export const SCHEDULE = {
  monday: [],
  tuesday: [],
  wednesday: [],
  thursday: [],
  friday: [],
  saturday: [],
  sunday: []
};
```

В каждой записи используются поля `time`, `subject`, `room`, `teacher`, `week`. Варианты `week`: `top`, `bottom`, `both`.

Загрузчик `js/services/data-service.js` открывает только выбранный файл курса. Он проверяет структуру данных, обязательные поля и интервал времени. Подробные примеры: [schedule-guide.md](schedule-guide.md).
