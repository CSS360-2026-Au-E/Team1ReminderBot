import { expect } from "chai";
import { parseOffsets, parseDateInZone, buildReminderTimes } from "../src/helpers/reminderTime";
import remind from "../src/commands/reminder";
import interactions from "../src/events/interactionCreate";
import { reminderCalendar } from "../src/helpers/reminderCalendar";
import store from "../src/helpers/reminderStore.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 1, 12, 0); // 2026-11-01 12:00 UTC

describe("reminder times", () => {
  it("reads a before list largest first", () => {
    const offsets = parseOffsets("30m, 1d,2h");
    expect(offsets.map((o) => o.ms)).to.deep.equal([DAY, 2 * HOUR, 30 * 60 * 1000]);
    expect(offsets[0].label).to.equal("1 day");
  });

  it("rejects a bad before entry", () => {
    expect(() => parseOffsets("1d, soon")).to.throw("soon");
    expect(() => parseOffsets("1m,2m,3m,4m,5m,6m")).to.throw("at most");
  });

  it("reads a Pacific date in daylight time and standard time", () => {
    // PDT is UTC-7, PST is UTC-8.
    expect(parseDateInZone("2026-10-30 14:30")).to.equal(Date.UTC(2026, 9, 30, 21, 30));
    expect(parseDateInZone("2026-11-05 09:00")).to.equal(Date.UTC(2026, 10, 5, 17, 0));
  });

  it("rejects badly formed or impossible dates", () => {
    expect(() => parseDateInZone("11/05/2026 9am")).to.throw("YYYY-MM-DD");
    expect(() => parseDateInZone("2026-02-30 10:00")).to.throw("not a real date");
    expect(() => parseDateInZone("2026-11-05 14:60")).to.throw("not a real date");
  });

  it("rejects a time skipped by spring forward, keeps the first fall-back hour", () => {
    expect(() => parseDateInZone("2027-03-14 02:30")).to.throw("spring forward");
    expect(parseDateInZone("2026-11-01 01:30")).to.equal(Date.UTC(2026, 10, 1, 8, 30));
  });

  it("drops repeated before times and caps their size", () => {
    expect(parseOffsets("1d, 24h, 1d")).to.have.length(1);
    expect(() => parseOffsets("99999d")).to.throw("not a time");
  });

  it("rejects times too far ahead instead of overflowing", () => {
    expect(() => buildReminderTimes({ amount: 200000000, unit: "day", now: NOW })).to.throw("5 years");
  });

  it("schedules a time from now plus each before time", () => {
    const plan = buildReminderTimes({ amount: 2, unit: "day", before: "1d, 1h", now: NOW });
    expect(plan.eventTime).to.equal(NOW + 2 * DAY);
    expect(plan.times.map((t) => t.time)).to.deep.equal([NOW + DAY, NOW + 2 * DAY - HOUR, NOW + 2 * DAY]);
    expect(plan.times.at(-1).label).to.equal("at the event");
  });

  it("skips before times that have already passed", () => {
    const plan = buildReminderTimes({ amount: 2, unit: "hour", before: "1d, 1h", now: NOW });
    expect(plan.skipped).to.deep.equal(["1 day"]);
    expect(plan.times).to.have.length(2);
  });

  it("needs exactly one of a date or an amount and unit", () => {
    expect(() => buildReminderTimes({ now: NOW })).to.throw("Give a date");
    expect(() => buildReminderTimes({ amount: 1, unit: "day", date: "2026-11-05 09:00", now: NOW })).to.throw("not both");
    expect(() => buildReminderTimes({ amount: 1, now: NOW })).to.throw("both an amount and a unit");
    expect(() => buildReminderTimes({ date: "2020-01-01 09:00", now: NOW })).to.throw("already passed");
  });
});

describe("/reminder", () => {
  const fakeInteraction = (userId, values) => {
    const replies = [];
    return {
      replies,
      user: { id: userId },
      customId: values.customId ?? "reminder:create",
      isStringSelectMenu: () => false,
      isButton: () => false,
      isModalSubmit: () => true,
      fields: {
        getTextInputValue: (name) => values[name] ?? "",
        getStringSelectValues: (name) => values[name] ? [values[name]] : [],
      },
      reply: async (message) => replies.push(message),
    };
  };

  const submit = (interaction) => interactions.execute(interaction, {
    commands: new Map([["reminder", remind]]),
  });

  it("keeps a quick reminder form with an early unit dropdown", async () => {
    expect(remind.data.toJSON().options).to.deep.equal([]);
    let form;
    await remind.handleCalendar({ customId: "reminder-calendar:delay", showModal: async (modal) => { form = modal.toJSON(); } });
    expect(form.custom_id).to.equal("reminder:create");
    expect(form.components).to.have.lengthOf(5);
    const unit = form.components.find(({ component }) => component.custom_id === "before_unit").component;
    expect(unit.required).to.equal(false);
    expect(unit.options.map((option) => option.label)).to.deep.equal(["Seconds", "Minutes", "Hours", "Days"]);
  });

  it("lists dates from today in a private, navigable month view", async () => {
    const view = reminderCalendar(undefined, new Date("2026-12-20T07:00:00Z"));
    expect(view.content).to.include("December 2026");
    const [dates, navigation] = view.components.map((row) => row.toJSON().components);
    expect(dates[0].options[0].value).to.equal("2026-12-19");
    expect(navigation[0].disabled).to.equal(true);
    expect(navigation[1].custom_id).to.equal("reminder-calendar:month:2027-01");
    let reply;
    await remind.execute({ reply: async (message) => { reply = message; } });
    expect(reply.flags).to.equal(64);
  });

  it("opens the selected date's hour dropdown and saves the exact Pacific time", async () => {
    const date = new Date(Date.now() + DAY * 2).toISOString().slice(0, 10);
    let form;
    await interactions.execute({
      isButton: () => false,
      isModalSubmit: () => false,
      isStringSelectMenu: () => true,
      customId: "reminder-calendar:day:0",
      values: [date],
      showModal: async (modal) => { form = modal.toJSON(); },
    }, { commands: new Map([["reminder", remind]]) });
    expect(form.title).to.include(date);
    expect(form.components).to.have.lengthOf(5);
    const hour = form.components.find(({ component }) => component.custom_id === "hour").component;
    expect(hour.options[14]).to.include({ label: "2 PM", value: "14" });

    await submit(fakeInteraction("remind-calendar", {
      customId: form.custom_id,
      message: "Exam",
      hour: "14",
      minute: "05",
      before_amounts: "15m",
      place: "Library",
    }));
    const eventTime = parseDateInZone(date + " 14:05");
    const saved = store.getUpcomingRemindersByPlace("remind-calendar", "Library");
    expect(saved.map((reminder) => reminder.nextRun)).to.deep.equal([eventTime - 15 * 60_000, eventTime]);
  });

  it("saves early reminders using the dropdown unit and lists them", async () => {
    const interaction = fakeInteraction("remind-test", { message: "Exam", when: "3 days", before_amounts: "30, 15", before_unit: "m" });
    await submit(interaction);

    const saved = store.getUpcomingReminders("remind-test");
    expect(saved.map((r) => r.message)).to.deep.equal(["Exam (30 minutes before)", "Exam (15 minutes before)", "Exam"]);
    expect(interaction.replies[0].content).to.include("I'll DM you");
  });

  it("saves a quick reminder with both early reminder fields blank", async () => {
    await submit(fakeInteraction("remind-quick", { message: "Study", when: "in 30m" }));
    expect(store.getUpcomingReminders("remind-quick")).to.have.length(1);
  });

  it("asks for a unit when early numbers are entered without one", async () => {
    const interaction = fakeInteraction("remind-unit", { message: "Exam", when: "2 hours", before_amounts: "15" });
    await submit(interaction);
    expect(store.getUpcomingReminders("remind-unit")).to.have.length(0);
    expect(interaction.replies[0].content).to.include("Choose a unit");
  });

  it("explains a bad input and saves nothing", async () => {
    const interaction = fakeInteraction("remind-bad", { message: "Exam", when: "tomorrow" });
    await submit(interaction);

    expect(store.getUpcomingReminders("remind-bad")).to.have.length(0);
    expect(interaction.replies[0].content).to.include("YYYY-MM-DD");
  });
});
