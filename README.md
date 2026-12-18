# Flow Friend🩸✨, a Period Tracking Whatsapp Bot
This repository contains the source code for a WhatsApp bot designed to help users track their menstrual cycles. The bot provides features such as period tracking and reminders.

## Table of Contents
* [Features](#features)
* [Setup](#setup)
* [Usage](#usage)
* [Contributing](#contributing)

### Features
* **Set/Modify Date**: Enables users to set or modify their menstrual cycle's start date.
* **Period Tracking**: Users can easily retrieve their most recent set date by simply sending a "Hi" message.
* **Reminders**: Sends reminders to users before their next period is expected.

### Setup
The bot uses [Baileys](https://github.com/WhiskeySockets/Baileys), a free open-source library that links a WhatsApp account as a "linked device" (like WhatsApp Web). No paid WhatsApp API is needed. Use a spare number if you can: Baileys is unofficial, so WhatsApp could restrict a number that behaves like spam.

1. Clone the repository:
```
  git clone https://github.com/sathwikreddygv/whatsapp-period-tracking-bot.git
```
2. Create a `.env` file (see `.env.example`):
```
  MONGODB_URL="mongodb+srv://<user>:<password>@<cluster>/test"
```
3. Install, build and run (Node 20+):
```
  npm install
  npm run dev
```
   Or with Docker (runs MongoDB too): `docker compose up`

4. Link the bot's WhatsApp account: scan the QR printed in the logs (or open `http://localhost:4000/qr`) from WhatsApp → **Linked devices** → **Link a device**. To use a pairing code instead, set `WHATSAPP_PAIRING_NUMBER` and pick "Link with phone number instead".

The session is stored in MongoDB (`whatsapp_auth` collection), so you only scan once, even across restarts and redeploys.

Reminders run inside the same process; no separate cron job is needed. Once a day (after `REMINDER_HOUR`, default 9am `Asia/Kolkata`) each user gets one reminder from 26 to 36 days after their last period.

### Hosting
The bot needs one always-on Node process; it keeps an outbound connection to WhatsApp, so no public webhook is required. `GET /` is a health check you can point an uptime pinger at.

### Usage
* Send "Hi" to the bot's WhatsApp number from a different WhatsApp account
* Reply "Got my period", then "Today", "Yesterday" or a date (YYYY-MM-DD)
* Send "Hi" anytime to see your last period date
* You'll get a daily reminder from 26 days after your last period date until you update it

### Contributing
Contributions to the WhatsApp Period Tracking Bot are welcome! To contribute:
* Feel free to raise issues/pull requests

