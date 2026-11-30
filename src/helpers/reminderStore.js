const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const DAY = 24 * 60 * 60 * 1000;
const repeatIntervals = { daily: DAY, weekly: 7 * DAY };
const databasePath = process.env.REMINDER_DB_PATH || "data/reminders.sqlite";

if (databasePath !== ":memory:") {
  mkdirSync(dirname(databasePath), { recursive: true });
}

const db = new DatabaseSync(databasePath);
db.exec(`
  CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    message TEXT NOT NULL,
    nextRun INTEGER,
    repeat TEXT NOT NULL,
    history TEXT NOT NULL DEFAULT '[]',
    completedAt INTEGER
  );
  CREATE INDEX IF NOT EXISTS reminders_by_user ON reminders (userId);
  CREATE INDEX IF NOT EXISTS reminders_by_next_run ON reminders (nextRun)
    WHERE nextRun IS NOT NULL;
`);

const insert = db.prepare(`
  INSERT INTO reminders (id, userId, message, nextRun, repeat)
  VALUES (?, ?, ?, ?, ?)
`);
const byUser = db.prepare("SELECT * FROM reminders WHERE userId = ? ORDER BY rowid");
const upcoming = db.prepare(`
  SELECT * FROM reminders WHERE userId = ? AND nextRun IS NOT NULL ORDER BY rowid
`);
const due = db.prepare("SELECT * FROM reminders WHERE nextRun <= ? ORDER BY nextRun, rowid");
const currentSchedule = db.prepare("SELECT nextRun FROM reminders WHERE id = ?");
const all = db.prepare("SELECT * FROM reminders ORDER BY rowid");
const complete = db.prepare(`
  UPDATE reminders SET nextRun = NULL, completedAt = ?
  WHERE userId = ? AND id = ? AND nextRun IS NOT NULL
`);
const fire = db.prepare(`
  UPDATE reminders SET nextRun = ?, history = ?
  WHERE id = ? AND nextRun = ?
`);
const snooze = db.prepare(`
  UPDATE reminders SET nextRun = ?
  WHERE userId = ? AND id = ? AND completedAt IS NULL
`);
const edit = db.prepare(`
  UPDATE reminders SET message = ?
  WHERE userId = ? AND id = ? AND nextRun IS NOT NULL
`);

const clear = db.prepare("DELETE FROM reminders WHERE userId = ? AND completedAt IS NOT NULL");

function readReminder(row) {
  return { ...row, history: JSON.parse(row.history) };
}

function addReminder(userId, message, time, repeat = "none", place = null) {
  const reminder = {
    id: `${Date.now()}-${Math.random()}`,
    userId,
    message,
    place: typeof place === "string" ? place.trim() || null : null,
    nextRun: new Date(time).getTime(),
    repeat,
    history: [],
    completedAt: null,
  };

  if (!Number.isFinite(reminder.nextRun)) {
    throw new Error("Invalid reminder date");
  }

  if (!["none", "daily", "weekly"].includes(repeat)) {
    throw new Error("Invalid repeat option");
  }

  const id = randomUUID();
  insert.run(id, userId, message, nextRun, repeat);
  return { id, userId, message, nextRun, repeat, history: [], completedAt: null };
}

function getUpcomingReminders(userId) {
  return upcoming.all(userId).map(readReminder);
}

function getUpcomingRemindersByPlace(userId, place) {
  const normalizedPlace = String(place ?? "").trim().toLowerCase();

  if (!normalizedPlace) return [];

  return reminders.filter(
    (reminder) =>
      reminder.userId === userId &&
      reminder.nextRun !== null &&
      typeof reminder.place === "string" &&
      reminder.place.trim().toLowerCase() === normalizedPlace
  );
}

function getPastReminders(userId) {
  return reminders
    .filter((reminder) => reminder.userId === userId)
    .flatMap((reminder) => [
      ...reminder.history.map((time) => ({
        message: reminder.message,
        time,
        status: "sent",
      })),
      ...(reminder.completedAt
        ? [
            {
              message: reminder.message,
              time: reminder.completedAt,
              status: "done",
            },
          ]
        : []),
    ]);
}

function isReminderStillScheduled(reminder) {
  return currentSchedule.get(reminder.id)?.nextRun === reminder.nextRun;
}

function getPastReminders(userId) {
  return byUser.all(userId).map(readReminder).flatMap((reminder) => [
    ...reminder.history.map((time) => ({
      message: reminder.message,
      time,
      status: "sent",
    })),
    ...(reminder.completedAt !== null
      ? [{ message: reminder.message, time: reminder.completedAt, status: "done" }]
      : []),
  ]);
}

function markReminderDone(userId, reminderId) {
  return complete.run(Date.now(), userId, reminderId).changes > 0;
}

function markReminderFired(reminder, now = Date.now()) {
  const { id, nextRun, repeat, history } = reminder;
  if (nextRun === null) return;

  const interval = repeatIntervals[repeat];
  const nextOccurrence = interval
    ? nextRun + Math.max(1, Math.floor((now - nextRun) / interval) + 1) * interval
    : null;

  // A snooze or completion can change the schedule while the Discord send is pending.
  fire.run(nextOccurrence, JSON.stringify([...history, nextRun]), id, nextRun);
}

function snoozeReminder(userId, reminderId, minutes = 5) {
  if (!Number.isFinite(minutes) || minutes <= 0) return false;
  return snooze.run(Date.now() + minutes * 60 * 1000, userId, reminderId).changes > 0;
}

function getReminderStats(userId) {
  const reminders = byUser.all(userId);
  const pending = reminders.filter((reminder) => reminder.nextRun !== null).length;
  const completed = reminders.filter((reminder) => reminder.completedAt !== null).length;
  return { pending, completed };
}

function getAllReminders() {
  return all.all().map(readReminder);
}

function searchReminders(userId, keyword) {
  if (typeof keyword !== "string" || !keyword.trim()) return [];

  const query = keyword.trim().toLowerCase();
  return byUser.all(userId)
    .filter((reminder) => reminder.message.toLowerCase().includes(query))
    .map(readReminder);
}

function clearCompletedReminders(userId) {
  return clear.run(userId).changes;
}

function editReminder(userId, reminderId, message) {
  if (typeof message !== "string" || !message.trim()) return false;
  if (message.trim().length > 200) return false;
  return edit.run(message.trim(), userId, reminderId).changes > 0;
}

module.exports = {
  editReminder,
  addReminder,
  getUpcomingReminders,
  getUpcomingRemindersByPlace,
  getDueReminders,
  isReminderStillScheduled,
  getPastReminders,
  markReminderDone,
  markReminderFired,
  snoozeReminder,
  getAllReminders,
  getReminderStats,
  searchReminders,
  clearCompletedReminders,
};
