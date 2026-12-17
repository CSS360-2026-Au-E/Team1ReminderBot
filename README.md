# Reminder Bot

A Discord bot that helps study groups remember what matters. Set a reminder with a slash command, add early pings before the event, and the bot DMs you when it's time.

## Commands

| Command | What it does |
|---|---|
| `/reminder` | Opens a Pacific-time calendar. Choose a date to set the time, or select **After a delay** for a quick reminder. For calendar reminders, enter early offsets such as 15m or 1h. For quick reminders, enter amounts and choose the unit. Both forms support an optional place. |
| `/repeatreminder message repeat minutes` | A daily or weekly reminder, starting in a set number of minutes |
| `/reminders` | View upcoming reminders with short IDs and access statistics, search, and completed reminder management through a menu |
| `/ping` | Check the bot is online and see its latency |
| `/testwelcome [user]` | Replay the welcome message a new member gets |

| `/help` | View available commands and instructions |
| `/about` | View bot information and version |
| `/editreminder` | Edit an upcoming reminder using its ID |
| `/place-reminders` | View upcoming reminders for a specific place |
| `/remindertomorrow` | View reminders scheduled for tomorrow |
| `/reminderduplicate id date` | Copy an existing reminder to a new Pacific date and time |
| `/studypoll` | Create a poll with 2–5 study time options; members can vote and the creator can close it. |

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

## Project status

- **v1.0 released** for Bot Project Task 3: reminders by time or date, early reminders, recurring reminders, and reminder history.
- **v2.0 released** for Bot Project Task 6: reminders can have a place, and `/place-reminders` shows the caller's upcoming reminders for that place. Users can mark reminders done, edit reminder messages, search reminders, view statistics, clear completed reminders, and access help and version information. Reminders persist in SQLite.

- **v2.1** for Bot Project Task 7: shorter reminder IDs, an upcoming-only reminder list, consolidated reminder management, reminder duplication, tomorrow's reminders, and group study time polls.

## Team members

- Khang Nguyen
- Tarang (TJ) Jammalamadaka
- Sameer Ahmed Khan
- Ayman Tuaum
- Ethan Frausto
