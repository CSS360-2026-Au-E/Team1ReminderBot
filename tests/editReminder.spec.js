import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import store from "../src/helpers/reminderStore";

describe("Edit reminder", () => {
  let user;
  let reminder;

  beforeEach(() => {
    user = randomUUID();
    reminder = store.addReminder(
      user, "Original message",
      Date.now() + 3600000
    );
  });

  it("updates the reminder message", () => {
    assert.equal(
      store.editReminder(user, reminder.id, "New message"),
      true
    );
    assert.equal(
      store.getUpcomingReminders(user)[0].message,
      "New message"
    );
  });

  it("preserves the scheduled time", () => {
    store.editReminder(user, reminder.id, "Updated");
    assert.equal(
      store.getUpcomingReminders(user)[0].nextRun,
      reminder.nextRun
    );
  });

  it("rejects edits by another user", () => {
    assert.equal(
      store.editReminder("other", reminder.id, "Updated"),
      false
    );
  });

  it("rejects empty messages", () => {
    assert.equal(
      store.editReminder(user, reminder.id, "   "),
      false
    );
  });

  it("rejects invalid reminder IDs", () => {
    assert.equal(
      store.editReminder(user, "invalid", "Updated"),
      false
    );
  });

  it("rejects completed reminders", () => {
    store.markReminderDone(user, reminder.id);
    assert.equal(
      store.editReminder(user, reminder.id, "Updated"),
      false
    );
  });
});
