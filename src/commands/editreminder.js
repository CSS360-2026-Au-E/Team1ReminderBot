import { SlashCommandBuilder } from "discord.js";
import reminderStore from "../helpers/reminderStore.js";

const command = {
  data: new SlashCommandBuilder()
    .setName("editreminder")
    .setDescription("Edit an upcoming reminder message")
    .addStringOption(option =>
      option.setName("id")
        .setDescription("Reminder ID from /reminders")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("message")
        .setDescription("New reminder message")
        .setMaxLength(200)
        .setRequired(true)),

  async execute(interaction) {
    const id = interaction.options.getString("id");
    const message = interaction.options.getString("message");

    const updated = reminderStore.editReminder(
      interaction.user.id, id, message
    );

    await interaction.reply({
      content: updated
        ? "Reminder updated successfully!"
        : "Unable to edit that reminder. Check the ID and message.",
      ephemeral: true
    });
  }
};

export default command;
