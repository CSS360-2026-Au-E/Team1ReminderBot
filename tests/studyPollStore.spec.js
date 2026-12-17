import { strict as assert } from "node:assert";
import store from "../src/helpers/studyPollStore.js";

function makePoll() {
  return store.createPoll({
    guildId: "study-poll-test-guild",
    channelId: "study-poll-test-channel",
    creatorId: "study-poll-test-creator",
    question: "When should we study?",
    options: ["Tuesday 6 PM PT", "Wednesday 5 PM PT"],
  });
}

describe("Study poll storage", function () {
  it("creates and retrieves a poll", function () {
    const poll = makePoll();

    assert.ok(poll.id);
    assert.equal(poll.question, "When should we study?");
    assert.deepEqual(poll.options, [
      "Tuesday 6 PM PT",
      "Wednesday 5 PM PT",
    ]);
    assert.equal(poll.status, "open");
    assert.deepEqual(poll.votes, []);

    assert.deepEqual(store.getPoll(poll.id), poll);
  });

  it("lets a member change their vote without adding a second vote", function () {
    const poll = makePoll();

    assert.equal(store.castVote(poll.id, "member-1", 0), true);
    assert.equal(store.castVote(poll.id, "member-1", 1), true);
    assert.equal(store.castVote(poll.id, "member-2", 0), true);

    const savedPoll = store.getPoll(poll.id);
    assert.equal(savedPoll.votes.length, 2);
    assert.deepEqual(savedPoll.votes, [
      { userId: "member-1", optionIndex: 1 },
      { userId: "member-2", optionIndex: 0 },
    ]);
  });

  it("allows only the creator to close the poll and rejects later votes", function () {
    const poll = makePoll();

    assert.equal(store.closePoll(poll.id, "someone-else"), false);
    assert.equal(store.closePoll(poll.id, poll.creatorId), true);
    assert.equal(store.getPoll(poll.id).status, "closed");
    assert.equal(store.castVote(poll.id, "member-1", 0), false);
  });

  it("rejects a vote for an option that does not exist", function () {
    const poll = makePoll();

    assert.equal(store.castVote(poll.id, "member-1", 2), false);
  });
});