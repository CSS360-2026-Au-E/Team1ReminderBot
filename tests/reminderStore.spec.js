
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import store from "../src/helpers/reminderStore.js";

describe("Reminder history and recurrence", function () {
  it("shows completed reminders in history", function () {
    const userId = "history-test";
    const reminder = store.addReminder(
      userId,
      "Study",
      Date.now() + 60000,
      "none"
    );

    store.markReminderFired(reminder);

    assert.equal(store.getPastReminders(userId).length, 1);
    assert.equal(store.getUpcomingReminders(userId).length, 0);
  });

  it("schedules the next daily reminder", function () {
    const reminder = store.addReminder(
      "daily-test",
      "Homework",
      Date.now() + 60000,
      "daily"
    );

    const firstRun = reminder.nextRun;
    store.markReminderFired(reminder);

    assert.equal(store.getUpcomingReminders(reminder.userId)[0].nextRun - firstRun, 86400000);
  });

  it("schedules the next weekly reminder", function () {
    const reminder = store.addReminder(
      "weekly-test",
      "Meeting",
      Date.now() + 60000,
      "weekly"
    );

    const firstRun = reminder.nextRun;
    store.markReminderFired(reminder);

    assert.equal(store.getUpcomingReminders(reminder.userId)[0].nextRun - firstRun, 604800000);
  });
});

  it("marks a reminder done for its owner and moves it to history", function () {
    const userId = "done-test";
    const reminder = store.addReminder(
      userId,
      "Finish architecture guide",
      Date.now() + 60000,
      "daily"
    );
    const scheduledTime = reminder.nextRun;

    assert.equal(store.markReminderDone("another-user", reminder.id), false);
    assert.equal(store.getUpcomingReminders(userId)[0].nextRun, scheduledTime);

    assert.equal(store.markReminderDone(userId, reminder.id), true);
    const savedReminder = store.getAllReminders().find((item) => item.id === reminder.id);
    assert.equal(savedReminder.nextRun, null);
    assert.ok(savedReminder.completedAt);

    assert.equal(store.getUpcomingReminders(userId).length, 0);
    assert.deepEqual(store.getPastReminders(userId), [
      {
        message: "Finish architecture guide",
        time: savedReminder.completedAt,
        status: "done",
      },
    ]);
  });


describe("Reminder statistics", function () {
  it("counts pending and completed reminders for each user", function () {
    const userId = "stats-test-user";
    const otherUser = "stats-other-user";

    const pending = store.addReminder(
      userId,
      "Pending task",
      Date.now() + 60000
    );

    const completed = store.addReminder(
      userId,
      "Completed task",
      Date.now() + 60000
    );

    store.addReminder(
      otherUser,
      "Someone else's task",
      Date.now() + 60000
    );

    store.markReminderDone(userId, completed.id);

    assert.deepEqual(store.getReminderStats(userId), {
      pending: 1,
      completed: 1
    });

    assert.deepEqual(store.getReminderStats(otherUser), {
      pending: 1,
      completed: 0
    });
  });
});

describe("Reminder search", function () {
  it("finds reminders by keyword for the correct user", function () {
    const userId = "search-test-user";
    const otherUser = "another-search-user";

    store.addReminder(userId, "Finish homework", Date.now() + 60000);
    store.addReminder(userId, "Buy groceries", Date.now() + 60000);
    store.addReminder(otherUser, "Homework for someone else", Date.now() + 60000);

    const results = store.searchReminders(userId, "HOMEWORK");

    assert.equal(results.length, 1);
    assert.equal(results[0].message, "Finish homework");
    assert.equal(store.searchReminders(userId, "missing-word").length, 0);
  });
});

describe("Clear completed reminders", function () {
  it("clears only the user's completed reminders", function () {
    const userId = "clear-test-user";
    const otherUser = "other-clear-user";

    const completed = store.addReminder(
      userId, "Completed task", Date.now() + 60000
    );
    const pending = store.addReminder(
      userId, "Pending task", Date.now() + 60000
    );
    const other = store.addReminder(
      otherUser, "Other task", Date.now() + 60000
    );

    store.markReminderDone(userId, completed.id);
    store.markReminderDone(otherUser, other.id);

    assert.equal(store.clearCompletedReminders(userId), 1);
    const ids = store.getAllReminders().map((reminder) => reminder.id);
    assert.ok(ids.includes(pending.id));
    assert.ok(ids.includes(other.id));
    assert.ok(!ids.includes(completed.id));
  });
});

describe("Reminder persistence", function () {
  it("restores schedules and history in a fresh process", function () {
    const directory = mkdtempSync(join(tmpdir(), "reminder-bot-"));
    const env = { ...process.env, REMINDER_DB_PATH: join(directory, "reminders.sqlite") };
    const runStore = (code) => execFileSync(process.execPath, ["-e",
      'const store = require("./src/helpers/reminderStore.js");' + code,
    ], { env, encoding: "utf8" });

    try {
      runStore(`
        const day = 86400000;
        const recurring = store.addReminder("user", "Daily", 1000, "daily");
        store.markReminderFired(recurring, 1000 + 2 * day);
        const snoozed = store.addReminder("user", "Snoozed", 1000);
        store.snoozeReminder("user", snoozed.id);
        const completed = store.addReminder("user", "Completed", 1000);
        store.markReminderDone("user", completed.id);
      `);
      const restored = JSON.parse(runStore(`
        console.log(JSON.stringify({
          upcoming: store.getUpcomingReminders("user"),
          due: store.getDueReminders(1000 + 3 * 86400000),
          history: store.getPastReminders("user"),
        }));
      `));
      assert.deepEqual(restored.upcoming.map((item) => item.message), ["Daily", "Snoozed"]);
      assert.equal(restored.due.length, 1);
      assert.equal(restored.due[0].id, restored.upcoming[0].id);
      assert.equal(restored.due[0].nextRun, 1000 + 3 * 86400000);
      assert.ok(restored.upcoming[1].nextRun > Date.now());
      assert.deepEqual(restored.history.map((entry) => entry.status), ["sent", "done"]);
      assert.equal(restored.history[0].time, 1000);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("Location reminders", function () {
  it("stores a place and defaults to no place", function () {
    const withPlace = store.addReminder(
      "place-save-test",
      "Return my book",
      Date.now() + 60000,
      "none",
      "Library"
    );
    const withoutPlace = store.addReminder(
      "no-place-test",
      "Study",
      Date.now() + 60000
    );

    assert.equal(withPlace.place, "Library");
    assert.equal(withoutPlace.place, null);
  });

  it("finds active reminders by place only for the matching user", function () {
    const userId = "place-owner-test";
    const matching = store.addReminder(
      userId,
      "Return my book",
      Date.now() + 60000,
      "none",
      "Library"
    );

    store.addReminder(
      "different-user-test",
      "Return my book",
      Date.now() + 60000,
      "none",
      "Library"
    );
    store.addReminder(
      userId,
      "Buy groceries",
      Date.now() + 60000,
      "none",
      "Market"
    );

    const completed = store.addReminder(
      userId,
      "Pick up a hold",
      Date.now() + 60000,
      "none",
      "Library"
    );
    store.markReminderDone(userId, completed.id);

    const results = store.getUpcomingRemindersByPlace(userId, " library ");

    assert.deepEqual(
      results.map((reminder) => reminder.id),
      [matching.id]
    );
    assert.deepEqual(
      store.getUpcomingRemindersByPlace(userId, "Unknown place"),
      []
    );
  });
});
