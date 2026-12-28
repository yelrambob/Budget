# Budget

A personal budget app for tracking bills (rent, credit cards, streaming, utilities and more), income, and what's left over each month. It's self-hosted: your data lives in one SQLite file on your own machine.

## Features

- **Month view**: what's due this month, what's paid, what's left to pay, and income minus bills. Use ‹ › to move between months.
- **Bills**: pick a category, tap a quick-pick (Rent, Netflix, Electric, Credit Card…), and enter the amount and due date. Frequencies: weekly, every 2 weeks, monthly, every 3 months, yearly, one time.
- **Fixed or variable amounts**: for variable bills (electric, credit card) you enter the real amount when you mark them paid.
- **Income**: paychecks, child support, alimony and other income, on the same schedules or with no set schedule.
- **Variable income**: for income that changes, enter a best guess (or let Budget use the average of your last 3 payments); when it arrives, tap **Got it** and enter what really came in. Payments that are late show as *Not received*. **+ Log money received** records extra money that came in off-schedule (bonuses, side jobs, back payments). The Income page shows the average of what each source has actually paid lately, and what came in over the last 3 months.
- **Debts**: give a credit card or loan its balance owed and APR (the bill's amount is the minimum payment). Payments you mark paid come off the balance automatically; un-marking one puts it back. The Debts page shows the total owed, minimums, monthly interest and an estimated payoff date for each. New charges and interest aren't known to the app, so update a balance from your statement now and then.
- **Bank linking (optional)**: connect your banks and cards through [SimpleFIN Bridge](https://bridge.simplefin.org) (a paid, read-only service). On the **Accounts** page, paste a setup token from SimpleFIN. Budget downloads balances for every connected account and their posted transactions (up to about 90 days back the first time), then syncs every 6 hours while it's running (or press **Sync now**).
  - **Accounts**: total assets, *selected* assets (only the accounts you tick ✓), total debt on cards and loans, and net worth, grouped by bank. The Month page shows total assets, selected accounts and total debt too. Each account can have a nickname, notes, and an interest rate (APR for cards and loans, APY for savings), with the monthly interest shown. Cards and loans linked to a bill keep that bill's balance up to date.
  - **Activity**: every transaction from every account, with search and filters. Pick one account to see its balance after each transaction. Add a note to any transaction.
  - Withdrawals that look like a bill, and deposits that look like income, show up under **To check** with a guess. Press OK to mark the bill paid or the income received. With **Always, for descriptions containing …**, any later transaction whose description contains that text is handled automatically. The text is pre-filled with the useful part (e.g. `ahs hospital cor payroll` from `AHS Hospital Cor PAYROLL PPD ID: 1620047000`), and you can shorten it. Rules are listed, editable, on the Accounts page. **Undo** reverses a match and drops its rule.
  The link is stored only in your `budget.db`. Disconnecting removes downloaded transactions and account notes, but leaves your bills, income and payments alone.
- **Categories** (from the Bills page): 12 defaults. Add, rename, recolor or delete them.
- **Works on phones**: open it in the browser and use "Add to Home Screen" so it behaves like an app. Dark mode follows your device.

## Download and run (easiest)

**Windows:** download **Budget-windows.zip** from the [Releases page](https://github.com/yelrambob/Budget/releases), unzip it, and double-click **Budget.exe**. Nothing else needs to be installed.
- Your browser opens on the app (http://localhost:8642). Double-clicking it again while it's running just reopens the tab.
- Your data is kept in the `Budget` folder in your user folder (`C:\Users\<you>\Budget\budget.db`), so it carries over when you download a newer version.
- The first time, Windows may say it "protected your PC". Click **More info → Run anyway**.
- To stop it, click **⏻ Quit** at the top right. (The button only shows up on the computer running Budget, not on your phone.)

**Mac / Linux:** download `budget-x.y.z.zip`, unzip it, and run `./start-mac-linux.sh`. This version needs [Node.js](https://nodejs.org) 22.13 or newer. Its data is saved in the `data` folder next to the script.

## Run from source (for development)

You need **Node.js 22.13 or newer** (https://nodejs.org, the LTS download).

```bash
git clone https://github.com/yelrambob/Budget.git
cd Budget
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

On GitHub, go to **Releases → Draft a new release**, create a new tag such as `v0.3.0`, and click **Publish**. The *Release* GitHub Action builds `Budget.exe` on Windows with that version, test-launches it, and a few minutes later attaches `Budget-windows.zip` and the portable `budget-<version>.zip` to your release. Pushing a `v*` tag does the same thing.

To build locally: `npm run exe` builds the single-file app for your OS in `dist/`, and `./scripts/package-release.sh` builds the portable zip.

## Tech

SvelteKit + Node's built-in SQLite (`node:sqlite`), with no external database or native modules. Money is stored as integer cents.
