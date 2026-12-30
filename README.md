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

## Android app

On your phone, download **Budget-android.apk** from the [Releases page](https://github.com/yelrambob/Budget/releases) and open it. The first time, Android asks you to allow installing apps from your browser. It needs Android 8 or newer on a 64-bit phone.

When it first opens, pick one:

- **On this phone**: Budget runs entirely on the phone, with no computer or server. Start fresh, or load a `budget.db` from your computer.
- **Connect to my server**: shows the Budget running on your home server (see below) or computer. Enter its address, such as `192.168.1.20:3000`, or its Tailscale name.

You can switch later: **⚙️ Settings → Phone app options**, or press and hold the app's icon.

**Moving your data from a computer to the phone**

1. On the computer running Budget, open **⚙️ Settings → Save a copy**. This gives you `budget.db` with everything in it. (With an older version that has no such button, click **⏻ Quit** first, then copy `budget.db` from the `Budget` folder in your user folder. Copying it while Budget is running can miss recent changes.)
2. Get the file onto the phone: USB cable, a cloud drive, or email to yourself. It contains your whole budget, and your bank link if you set one up, so delete any extra copies afterward.
3. In the app, choose **Load budget.db from my computer** and pick the file.

The phone's copy is separate from the computer's: changes on one don't show up on the other. For one shared budget, use a server. To move data back, use **Save a copy of my data** in the phone app options.

**Updating:** if you set up a signing key (see [Android signing key](#android-signing-key)), install the newer APK over the old one and your data stays. Without one, Android refuses the update: use **Save a copy of my data** first, uninstall the old app (this erases its data), install the new one, and load the copy.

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

To start with the data you already have, put your `budget.db` in that `data` folder before the first start.

### Reach it from anywhere with Tailscale

1. Install Tailscale on the server (https://tailscale.com/download) and sign in.
2. Install the Tailscale app on your phone and laptop and sign in with the same account.
3. Open `http://<server-name>:3000` from any of those devices, on any network.

Nothing is exposed to the public internet. Only your own devices can reach it.

### Backups

All your data is the single file `data/budget.db`. Back it up by copying that file somewhere safe, for example as a nightly cron job.

## Making a release

On GitHub, go to **Releases → Draft a new release**, create a new tag such as `v0.3.0`, and click **Publish**. The *Release* GitHub Action builds `Budget.exe` on Windows with that version, test-launches it, and a few minutes later attaches `Budget-windows.zip` and the portable `budget-<version>.zip` to your release. It also builds the Android app, tries it in an emulator, and attaches `Budget-android.apk`. Pushing a `v*` tag does the same thing.

To build locally: `npm run exe` builds the single-file app for your OS in `dist/`, and `./scripts/package-release.sh` builds the portable zip.

### Android signing key

Android only installs an update that is signed with the same key as the installed app. Set up a key once, before you install the app, so later versions can update it. On a computer with Java (Git Bash on Windows works):

```bash
keytool -genkeypair -keystore budget-key.p12 -storetype PKCS12 -alias budget -keyalg RSA -keysize 3072 -validity 20000 -dname "CN=Budget"
base64 -w0 budget-key.p12 > budget-key.txt
```

On GitHub, go to **Settings → Secrets and variables → Actions** and add two secrets: `ANDROID_KEYSTORE_BASE64` (everything in `budget-key.txt`) and `ANDROID_KEYSTORE_PASSWORD` (the password you chose). Then delete `budget-key.txt`, and keep `budget-key.p12` and its password somewhere safe. Never commit them.

Without these secrets the release still builds, signed with a one-time key.

## Tech

SvelteKit + Node's built-in SQLite (`node:sqlite`), with no external database or native modules. Money is stored as integer cents.

The Android app (`android/`) is a WebView plus the same server, run by [Node.js for Mobile](https://github.com/nodejs-mobile/nodejs-mobile) with SQLite compiled to WebAssembly. To build it you need the Android SDK and NDK: `npm run android:server && ./android/fetch-node.sh && gradle -p android assembleRelease`.
