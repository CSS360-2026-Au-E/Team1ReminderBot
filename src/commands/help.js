import { SlashCommandBuilder } from "discord.js";

const command = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("View available bot commands and usage instructions"),

  async execute(interaction) {
    const commands = [...interaction.client.commands.values()]
      .sort((a, b) => a.data.name.localeCompare(b.data.name))
      .map(cmd => `**/${cmd.data.name}** - ${cmd.data.description}`)
      .join("\n");

    await interaction.reply({
      content: `**Reminder Bot Help**\n\n${commands}\n\n**Getting started:**\nUse /reminder to create a reminder.\nUse /reminders to view and manage your reminders.\nUse /reminder and fill in the message, amount, and unit fields.`,
      ephemeral: true,
    });
  },
};

export default command;
