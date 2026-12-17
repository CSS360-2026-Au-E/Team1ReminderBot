import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
} from "discord.js";
import studyPollStore from "../helpers/studyPollStore.js";

const { createPoll, getPoll, castVote, closePoll } = studyPollStore;

function resultSummary(poll) {
  const counts = poll.options.map(
    (_, index) => poll.votes.filter((vote) => vote.optionIndex === index).length
  );
  const highestCount = Math.max(...counts);

  if (highestCount === 0) {
    return "No votes were cast.";
  }

  const winners = counts
    .map((count, index) => (count === highestCount ? index : -1))
    .filter((index) => index !== -1);

  if (winners.length > 1) {
    const tiedOptions = winners
      .map((index) => `**${poll.options[index]}**`)
      .join(", ");
    return `It's a tie between ${tiedOptions} (${highestCount} votes each).`;
  }

  return `**${poll.options[winners[0]]}** wins with ${highestCount} vote(s).`;
}

function createPollReply(poll) {
  const optionLines = poll.options.map((option, index) => {
    const voters = poll.votes
      .filter((vote) => vote.optionIndex === index)
      .map((vote) => `<@${vote.userId}>`);

    const voterText = voters.length ? voters.join(", ") : "No votes yet";
    return `**${index + 1}. ${option}** — ${voters.length} vote(s)\nVoters: ${voterText}`;
  });

  const statusText =
    poll.status === "closed"
      ? `\n\n🏁 **Poll closed.** ${resultSummary(poll)}`
      : `\n\nCreated by <@${poll.creatorId}>. Vote for one option; you can change your vote.`;

  const voteButtons = poll.options.map((_, index) =>
    new ButtonBuilder()
      .setCustomId(`studypoll:vote:${poll.id}:${index}`)
      .setLabel(`Vote ${index + 1}`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(poll.status === "closed")
  );

  const closeButton = new ButtonBuilder()
    .setCustomId(`studypoll:close:${poll.id}`)
    .setLabel("Close poll")
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(poll.status === "closed");

  return {
    content: `📚 **Group study time poll**\n**${poll.question}**\n\n${optionLines.join("\n\n")}${statusText}`,
    components: [
      new ActionRowBuilder().addComponents(voteButtons),
      new ActionRowBuilder().addComponents(closeButton),
    ],
    allowedMentions: { parse: [] },
  };
}

const command = {
  data: new SlashCommandBuilder()
    .setName("studypoll")
    .setDescription("Create a poll to choose a group study time.")
    .addStringOption((option) =>
      option
        .setName("question")
        .setDescription("What is the group choosing?")
        .setMinLength(1)
        .setMaxLength(100)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("slot1")
        .setDescription("First time option, including its time zone.")
        .setMaxLength(80)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("slot2")
        .setDescription("Second time option, including its time zone.")
        .setMaxLength(80)
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("slot3")
        .setDescription("Optional third time option.")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName("slot4")
        .setDescription("Optional fourth time option.")
        .setMaxLength(80)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName("slot5")
        .setDescription("Optional fifth time option.")
        .setMaxLength(80)
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: "Study polls can only be created in a server.",
        ephemeral: true,
      });
      return;
    }

    const question = interaction.options.getString("question", true);
    const options = ["slot1", "slot2", "slot3", "slot4", "slot5"]
      .map((name) => interaction.options.getString(name))
      .filter((value) => value !== null && value.trim().length > 0)
      .map((value) => value.trim());

    const normalizedOptions = options.map((option) => option.toLowerCase());
    if (new Set(normalizedOptions).size !== options.length) {
      await interaction.reply({
        content: "Each time option must be different.",
        ephemeral: true,
      });
      return;
    }

    const poll = createPoll({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      creatorId: interaction.user.id,
      question,
      options,
    });

    await interaction.reply(createPollReply(poll));
  },

  async handleButton(interaction) {
    const [namespace, action, pollId, optionIndexValue] =
      interaction.customId.split(":");

    if (namespace !== "studypoll") return;

    const poll = getPoll(pollId);
    if (
      !poll ||
      poll.guildId !== interaction.guildId ||
      poll.channelId !== interaction.channelId
    ) {
      await interaction.reply({
        content: "This poll could not be found.",
        ephemeral: true,
      });
      return;
    }

    if (action === "vote") {
      if (poll.status !== "open") {
        await interaction.reply({
          content: "This poll is closed.",
          ephemeral: true,
        });
        return;
      }

      const optionIndex = Number(optionIndexValue);
      if (!castVote(pollId, interaction.user.id, optionIndex)) {
        await interaction.reply({
          content: "That vote could not be saved.",
          ephemeral: true,
        });
        return;
      }

      await interaction.update(createPollReply(getPoll(pollId)));
      return;
    }

    if (action === "close") {
      if (poll.creatorId !== interaction.user.id) {
        await interaction.reply({
          content: "Only the poll creator can close this poll.",
          ephemeral: true,
        });
        return;
      }

      if (!closePoll(pollId, interaction.user.id)) {
        await interaction.reply({
          content: "This poll is already closed.",
          ephemeral: true,
        });
        return;
      }

      await interaction.update(createPollReply(getPoll(pollId)));
    }
  },
};

export default command;