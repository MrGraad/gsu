import test from "node:test";
import assert from "node:assert/strict";
import {
  dateFromKey,
  toDateKey,
  getISOWeekNumber,
  getISOWeekType
} from "../js/utils/date-utils.js";

test("date keys: используют ISO-формат с ведущими нулями", () => {
  assert.equal(toDateKey(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(toDateKey(new Date(2026, 8, 9)), "2026-09-09");
  assert.equal(toDateKey(new Date(2026, 11, 31)), "2026-12-31");
  assert.equal(toDateKey(new Date(2024, 1, 29)), "2024-02-29");
});

test("date keys: обратный разбор принимает новый и старый формат", () => {
  for (const key of ["2026-01-05", "2026-1-5", "2026-01-5", "2026-1-05", "2026-0-5"]) {
    const date = dateFromKey(key);
    assert.equal(Number.isNaN(date.getTime()), false, `${key} должен разбираться`);
    assert.equal(toDateKey(date), "2026-01-05");
  }
});

test("date keys: несуществующие и неполные даты отклоняются", () => {
  for (const key of ["", "2026", "2026-02-31", "2026-13-01", "2026-12-32", "text"]) {
    const date = dateFromKey(key);
    assert.equal(Number.isNaN(date.getTime()), true, `${key || "(пусто)"} должен быть отклонён`);
  }
});

test("date keys: ключи всех месяцев остаются стабильными", () => {
  for (let month = 1; month <= 12; month += 1) {
    const key = toDateKey(new Date(2026, month - 1, 1));
    assert.equal(key, `2026-${String(month).padStart(2, "0")}-01`);
    assert.equal(toDateKey(dateFromKey(key)), key);
  }
});

test("ISO-недели: тип недели следует настройке нечётной недели", () => {
  const odd = new Date(2026, 10, 21); // ISO 47
  const even = new Date(2026, 10, 28); // ISO 48
  assert.equal(getISOWeekNumber(odd), 47);
  assert.equal(getISOWeekNumber(even), 48);
  assert.equal(getISOWeekType(odd, "below"), "below");
  assert.equal(getISOWeekType(even, "below"), "above");
});
