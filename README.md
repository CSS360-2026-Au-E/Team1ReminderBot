# Reminder Bot

A Discord bot that helps study groups remember what matters. Set a reminder with a slash command, add early pings before the event, and the bot DMs you when it's time.

## Commands (v2.0)

| Command | What it does |
|---|---|
| `/reminder` | Opens a Pacific-time calendar. Choose a date to set the time, or select **After a delay** for a quick reminder. For early pings, enter amounts and choose the unit. |
| `/repeatreminder message repeat minutes` | A daily or weekly reminder, starting in a set number of minutes |
| `/reminders` | View your upcoming and past reminders |
| `/ping` | Check the bot is online and see its latency |
| `/testwelcome [user]` | Replay the welcome message a new member gets |

| `/help` | View available commands and instructions |
| `/about` | View bot information and version |
| `/reminderstats` | View reminder statistics |
| `/remindersearch` | Search reminders |
| `/reminderclear` | Clear completed reminders |

The bot also welcomes new members when they join the server.

## Known limits

- Dates are read as Pacific time. Discord shows the confirmed times in each person's own time zone.
- Reminders are sent by DM, so members need DMs from server members turned on.

## Running it

Use Node.js 24 for local development.

1. Copy your bot token into a `.env` file as `TOKEN=...` (never commit it).
2. `npm install`
3. `npm start`

SQLite stores reminders and delivery history in `data/reminders.sqlite` by default. Set `REMINDER_DB_PATH` to choose a different file. If the bot is offline when a reminder is due, it sends it after startup. A recurring reminder sends one catch-up DM and then resumes its regular schedule.

For a single bot instance on Docker, run `docker compose up -d --build` from this directory with your `TOKEN` in `.env`. Run the same command after updating the code. Compose reuses the `team1reminderbot-data` volume, mounted at `/data`, across container replacements. Avoid `docker compose down -v`, which deletes the volume and its reminders. If you deploy the image from Docker Hub directly, mount that same named volume at `/data` each time.

Run the tests with `npm test`. They use an in-memory database and also run on every pull request.

## Project Status

- v1.0 released (Bot Project Task 3): reminders by time or date, early pings, recurring reminders, reminder history.

- v2.0 in preparation (Bot Project Task 6): SQLite persistence, calendar picker, reminder statistics, search, clear, help, about, and dependency security improvements.

## Team Members

- Khang Nguyen
- Tarang (TJ) Jammalamadaka
- Sameer Ahmed Khan
- Ayman Tuaum
- Ethan Frausto
