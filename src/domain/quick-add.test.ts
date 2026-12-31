import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "./quick-add";

const today = "2026-06-10"; // Wednesday
const categories = [
  { id: "c1", name: "Academics" },
  { id: "c2", name: "Coding" },
  { id: "c3", name: "Personal development" },
];
const parse = (text: string) => parseQuickAdd(text, today, categories);

describe("quick add", () => {
  it("leaves a plain title alone", () => {
    expect(parse("Call the bank")).toEqual({ title: "Call the bank", tags: [] });
  });
  it("reads everything in one line", () => {
    expect(parse("Finish DBMS assignment fri 90m !high #academics")).toEqual({
      title: "Finish DBMS assignment",
      dueDate: "2026-06-12",
      estimateMin: 90,
      importance: 3,
      categoryId: "c1",
      tags: [],
    });
  });
  it.each([
    ["x today", "2026-06-10"],
    ["x tomorrow", "2026-06-11"],
    ["x wed", "2026-06-17"], // today's weekday means the next one
    ["x next monday", "2026-06-15"],
    ["x in 3 days", "2026-06-13"],
    ["x in 2 weeks", "2026-06-24"],
    ["x 12 jan", "2027-01-12"], // already past this year
    ["x jul 4", "2026-07-04"],
    ["x 2026-12-01", "2026-12-01"],
    ["x 15 mar 2027", "2027-03-15"],
    ["x march 15, 2027", "2027-03-15"],
    ["x 15/03/2027", "2027-03-15"],
  ])("%s", (text, dueDate) => expect(parse(text)).toMatchObject({ title: "x", dueDate }));

  it("does not accept days that do not exist", () => {
    expect(parse("x 31 feb").dueDate).toBeUndefined();
    expect(parse("x 31 feb").title).toBe("x 31 feb");
  });
  it.each([
    ["x 45m", 45],
    ["x 2h", 120],
    ["x 1.5h", 90],
    ["x 1h30m", 90],
    ["x 20 min", 20],
  ])("%s", (text, estimateMin) => expect(parse(text)).toMatchObject({ title: "x", estimateMin }));

  it.each([
    ["x 6am", 360],
    ["x at 6:30 pm", 1110],
    ["x 12am", 0],
    ["x 12pm", 720],
    ["x 18:45", 1125],
  ])("%s", (text, startMin) => expect(parse(text)).toMatchObject({ title: "x", startMin }));
  it("does not accept times that do not exist", () => {
    expect(parse("x 13pm").startMin).toBeUndefined();
    expect(parse("x 25:00").startMin).toBeUndefined();
  });
  it("reads a line of a year plan", () => {
    expect(parse("Gym every mon, wed 6am from 1 jan 2027")).toMatchObject({
      title: "Gym", startMin: 360, dueDate: "2027-01-01", rule: { type: "weekly", weekdays: [1, 3] },
    });
  });

  it.each([
    ["x every day", { type: "daily", every: 1 }],
    ["x daily", { type: "daily", every: 1 }],
    ["x every 3 days", { type: "daily", every: 3 }],
    ["x every weekday", { type: "weekly", weekdays: [1, 2, 3, 4, 5] }],
    ["x every mon, wed and fri", { type: "weekly", weekdays: [1, 3, 5] }],
    ["x every month on 5", { type: "monthly", day: 5 }],
  ])("%s", (text, rule) => expect(parse(text)).toMatchObject({ title: "x", rule }));

  it("turns unknown hashtags into tags and matches category prefixes", () => {
    expect(parse("x #exam #cod")).toMatchObject({ title: "x", tags: ["exam"], categoryId: "c2" });
    expect(parse("x #personal")).toMatchObject({ categoryId: "c3" });
  });
  it("does not mistake ordinary words for dates or lengths", () => {
    expect(parse("Read Monday Begins on Saturday chapter 3m wide").title).not.toBe("");
    expect(parse("Marching band practice")).toEqual({ title: "Marching band practice", tags: [] });
    expect(parse("Buy 2 pens")).toEqual({ title: "Buy 2 pens", tags: [] });
    expect(parse("Email c#")).toEqual({ title: "Email c#", tags: [] });
  });
  it("keeps words inside quotes as they are", () => {
    expect(parse('"Today show" notes tomorrow')).toMatchObject({ title: "Today show notes", dueDate: "2026-06-11" });
  });
  it("falls back to the raw text when nothing would be left as a title", () => {
    expect(parse("tomorrow").title).toBe("tomorrow");
    expect(parse("tomorrow").dueDate).toBeUndefined();
  });
});

it("repeats from the day it is written for", () => {
  expect(parseQuickAdd("Laundry every week", "2026-12-31", [], "2027-03-15").rule).toEqual({ type: "weekly", weekdays: [1] });
});

it("repeats weekly or monthly from the deadline, or from today", () => {
  const read = (text: string) => parseQuickAdd(text, "2026-12-31", []); // a Thursday
  expect(read("Laundry every week")).toMatchObject({ title: "Laundry", rule: { type: "weekly", weekdays: [4] } });
  expect(read("Laundry fri every week")).toMatchObject({ title: "Laundry", dueDate: "2027-01-01", rule: { type: "weekly", weekdays: [5] } });
  expect(read("Pay rent every month")).toMatchObject({ title: "Pay rent", rule: { type: "monthly", day: 31 } });
  expect(read("Plan every weekday")).toMatchObject({ title: "Plan", rule: { type: "weekly", weekdays: [1, 2, 3, 4, 5] } });
});
