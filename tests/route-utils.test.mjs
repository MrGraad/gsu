import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeView,
  isValidDateKey,
  parseRoute,
  buildRoute
} from "../js/utils/route-utils.js";

test("route: разбирает раздел, выбор и дату из hash", () => {
  assert.deepEqual(parseRoute("#schedule?faculty=physics-it&group=pf&course=1&date=2026-11-20"), {
    view: "schedule",
    facultyId: "physics-it",
    groupId: "pf",
    course: 1,
    date: "2026-11-20",
    mode: "day"
  });
  assert.equal(parseRoute("#teachers").view, "teachers");
  assert.equal(parseRoute("#about?faculty=physics-it").view, "about");
});

test("route: неизвестный раздел заменяется расписанием", () => {
  assert.equal(parseRoute("#unknown").view, "schedule");
  assert.equal(parseRoute("").view, "schedule");
  assert.equal(normalizeView("ABOUT"), "about");
  assert.equal(normalizeView("rooms"), "schedule");
});

test("route: невалидные курс и дата отбрасываются", () => {
  assert.equal(parseRoute("#schedule?course=9").course, null);
  assert.equal(parseRoute("#schedule?course=0").course, null);
  assert.equal(parseRoute("#schedule?course=2.5").course, null);
  assert.equal(parseRoute("#schedule?date=2026-02-31").date, "");
  assert.equal(parseRoute("#schedule?date=2026-2-1").date, "");
  assert.equal(isValidDateKey("2024-02-29"), true);
  assert.equal(isValidDateKey("2026-02-29"), false);
});

test("route: собирает hash в стабильном формате", () => {
  const hash = buildRoute({
    view: "schedule",
    facultyId: "physics-it",
    groupId: "pf",
    course: 1,
    date: "2026-11-20"
  });
  assert.equal(hash, "#schedule?faculty=physics-it&group=pf&course=1&date=2026-11-20");
  assert.deepEqual(parseRoute(hash), {
    view: "schedule",
    facultyId: "physics-it",
    groupId: "pf",
    course: 1,
    date: "2026-11-20",
    mode: "day"
  });
  assert.equal(buildRoute({ view: "about" }), "#about");
  assert.equal(buildRoute({ view: "rooms" }), "#schedule");
});

test("route: месячный режим по умолчанию и обратная совместимость", () => {
  assert.equal(parseRoute("#schedule").mode, "month");
  assert.equal(parseRoute("#schedule?faculty=physics-it&mode=month&date=2026-12-01").mode, "month");
  assert.equal(parseRoute("#schedule?mode=day").mode, "day");
  assert.equal(parseRoute("#schedule?mode=unknown&date=2026-12-01").mode, "day");
  assert.equal(
    buildRoute({ view: "schedule", mode: "month", date: "2026-12-01" }),
    "#schedule?mode=month&date=2026-12-01"
  );
});
