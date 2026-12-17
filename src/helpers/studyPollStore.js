const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");
const { dirname } = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const databasePath = process.env.REMINDER_DB_PATH || "data/reminders.sqlite";

if (databasePath !== ":memory:") {
  mkdirSync(dirname(databasePath), { recursive: true });
}

const db = new DatabaseSync(databasePath);
db.exec("PRAGMA busy_timeout = 5000");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS study_polls (
    id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    question TEXT NOT NULL,
    options_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open'
      CHECK (status IN ('open', 'closed')),
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS study_poll_votes (
    poll_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    option_index INTEGER NOT NULL,
    PRIMARY KEY (poll_id, user_id),
    FOREIGN KEY (poll_id) REFERENCES study_polls(id) ON DELETE CASCADE
  );
`);

const insertPoll = db.prepare(`
  INSERT INTO study_polls
    (id, guild_id, channel_id, creator_id, question, options_json, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const pollById = db.prepare("SELECT * FROM study_polls WHERE id = ?");
const votesByPoll = db.prepare(`
  SELECT user_id, option_index
  FROM study_poll_votes
  WHERE poll_id = ?
  ORDER BY rowid
`);

const upsertVote = db.prepare(`
  INSERT INTO study_poll_votes (poll_id, user_id, option_index)
  VALUES (?, ?, ?)
  ON CONFLICT (poll_id, user_id)
  DO UPDATE SET option_index = excluded.option_index
`);

const closeOpenPoll = db.prepare(`
  UPDATE study_polls
  SET status = 'closed', closed_at = ?
  WHERE id = ? AND creator_id = ? AND status = 'open'
`);

function getPoll(pollId) {
  const row = pollById.get(pollId);
  if (!row) return null;

  return {
    id: row.id,
    guildId: row.guild_id,
    channelId: row.channel_id,
    creatorId: row.creator_id,
    question: row.question,
    options: JSON.parse(row.options_json),
    status: row.status,
    createdAt: row.created_at,
    closedAt: row.closed_at,
    votes: votesByPoll.all(pollId).map((vote) => ({
      userId: vote.user_id,
      optionIndex: vote.option_index,
    })),
  };
}

function createPoll({ guildId, channelId, creatorId, question, options }) {
  const cleanQuestion = String(question ?? "").trim();
  const cleanOptions = Array.isArray(options)
    ? options.map((option) => String(option ?? "").trim())
    : [];

  if (!guildId || !channelId || !creatorId) {
    throw new Error("A poll needs a server, channel, and creator.");
  }

  if (!cleanQuestion || cleanQuestion.length > 100) {
    throw new Error("Question must be between 1 and 100 characters.");
  }

  if (cleanOptions.length < 2 || cleanOptions.length > 5) {
    throw new Error("A poll must have between 2 and 5 options.");
  }

  if (cleanOptions.some((option) => !option || option.length > 80)) {
    throw new Error("Each option must be between 1 and 80 characters.");
  }

  const id = randomUUID();

  insertPoll.run(
    id,
    guildId,
    channelId,
    creatorId,
    cleanQuestion,
    JSON.stringify(cleanOptions),
    Date.now()
  );

  return getPoll(id);
}

function castVote(pollId, userId, optionIndex) {
  if (!Number.isInteger(optionIndex)) return false;

  db.exec("BEGIN IMMEDIATE");

  try {
    const poll = pollById.get(pollId);

    if (
      !poll ||
      poll.status !== "open" ||
      optionIndex < 0 ||
      optionIndex >= JSON.parse(poll.options_json).length
    ) {
      db.exec("ROLLBACK");
      return false;
    }

    upsertVote.run(pollId, userId, optionIndex);
    db.exec("COMMIT");
    return true;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function closePoll(pollId, creatorId) {
  return closeOpenPoll.run(Date.now(), pollId, creatorId).changes > 0;
}

module.exports = {
  createPoll,
  getPoll,
  castVote,
  closePoll,
};