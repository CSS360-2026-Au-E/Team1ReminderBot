import { SlashCommandBuilder } from "discord.js";
import { version } from "../../package.json";

const command = {
  data: new SlashCommandBuilder()
    .setName("about")
    .setDescription("View information about the reminder bot"),

  async execute(interaction) {
    await interaction.reply({
      content: [
        "**Team 1 Reminder Bot**",
        `Version: ${version}`,
        "Created by Team 1 for CSS 360.",
        "Create, manage, and receive reminders through Discord.",
        "GitHub: https://github.com/CSS360-2026-Au-E/Team1ReminderBot",
        "Use /help to view available commands."
      ].join("\n"),
      ephemeral: true,
    });
  },
};

export default command;
