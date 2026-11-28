# Budget

A personal budget app for tracking bills (rent, credit cards, streaming, utilities and more), income, and what's left over each month. It's self-hosted: your data lives in one SQLite file on your own machine.

## Features

- **Month view**: what's due this month, what's paid, what's left to pay, and income minus bills. Use ‹ › to move between months.
- **Bills**: pick a category, tap a quick-pick (Rent, Netflix, Electric, Credit Card…), and enter the amount and due date. Frequencies: weekly, every 2 weeks, monthly, every 3 months, yearly, one time.
- **Fixed or variable amounts**: for variable bills (electric, credit card) you enter the real amount when you mark them paid.
- **Income**: paychecks and other income, on the same schedules.
- **Categories**: 12 defaults. Add, rename, recolor or delete them.
- **Works on phones**: open it in the browser and use "Add to Home Screen" so it behaves like an app. Dark mode follows your device.

## Download and run (easiest)

1. Install **Node.js 22.13 or newer** (LTS) from https://nodejs.org.
2. Download `budget-x.y.z.zip` from the [Releases page](https://github.com/yelrambob/Budget/releases) and unzip it.
3. Windows: double-click **Start Budget (Windows).bat**. Mac/Linux: run `./start-mac-linux.sh`.
4. Your browser opens at http://localhost:3000. Your data is saved in the `data` folder inside the unzipped folder.

To upgrade, unzip the new release and copy your `data` folder into it.

## Run from source (for development)

You need **Node.js 22.13 or newer** (https://nodejs.org, the LTS download).

```bash
git clone https://github.com/yelrambob/Budget.git
cd Budget
git checkout claude/peaceful-goldberg-ajknbm
npm install
npm run dev
```

Then open http://localhost:5173. The data is saved in `data/budget.db` in the project folder.

Other devices on your home Wi-Fi can open it too: use the "Network" address that `npm run dev` prints.

## Run it on your home server (Docker)

On the server, install Docker, copy or clone this folder, then:

```bash
docker compose up -d --build
```

The app runs at `http://<server>:3000`, and data is stored in `./data` next to `docker-compose.yml`.

To update after pulling new code:

```bash
git pull && docker compose up -d --build
```

### Reach it from anywhere with Tailscale

1. Install Tailscale on the server (https://tailscale.com/download) and sign in.
2. Install the Tailscale app on your phone and laptop and sign in with the same account.
3. Open `http://<server-name>:3000` from any of those devices, on any network.

Nothing is exposed to the public internet. Only your own devices can reach it.

### Backups

All your data is the single file `data/budget.db`. Back it up by copying that file somewhere safe, for example as a nightly cron job.

## Making a release

Bump `version` in `package.json` and push. The *Release* GitHub Action builds `budget-<version>.zip` and publishes it. To build the zip locally, run `./scripts/package-release.sh`.

## Tech

SvelteKit + Node's built-in SQLite (`node:sqlite`), with no external database or native modules. Money is stored as integer cents.
