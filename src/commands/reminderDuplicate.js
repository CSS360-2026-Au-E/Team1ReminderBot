import { SlashCommandBuilder } from "discord.js";
import reminderStore from "../helpers/reminderStore.js";
import { buildReminderTimes } from "../helpers/reminderTime.js";

const command = {
  data: new SlashCommandBuilder()
    .setName("reminderduplicate")
    .setDescription("Copy an existing reminder to a new time")
    .addStringOption(option =>
      option.setName("id")
        .setDescription("ID of the original reminder")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("date")
        .setDescription("New Pacific date and time: YYYY-MM-DD HH:MM")
        .setRequired(true)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const id = interaction.options.getString("id").trim();
    const date = interaction.options.getString("date");

    const original = reminderStore.getUpcomingReminders(userId)
      .find(reminder =>
        reminder.id === id ||
        reminder.shortId === id.toLowerCase()
      );

    if (!original) {
      await interaction.reply({
        content: "Reminder not found. Check your reminder ID.",
        ephemeral: true,
      });
      return;
    }

    let time;

    try {
      time = buildReminderTimes({ date }).eventTime;
    } catch (error) {
      await interaction.reply({
        content: error.message,
        ephemeral: true,
      });
      return;
    }

    const copy = reminderStore.addReminder(
      userId,
      original.message,
      time,
      original.repeat,
      original.place
    );

    await interaction.reply({
      content:
        "**Reminder duplicated successfully!**\n" +
        `Message: ${copy.message}\n` +
        `New ID: ${copy.shortId}\n` +
        `Scheduled: <t:${Math.floor(copy.nextRun / 1000)}:f>`,
      ephemeral: true,
      allowedMentions: { parse: [] },
    });
  },
};

export default command;
