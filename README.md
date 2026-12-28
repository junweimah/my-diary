# My Diary

A private diary and gratitude web app for one person. It is a static website with no server of its own. Everything you write goes to your own Google Drive.

**Status:** phase 4 of 5. Writing, reading, calendar and search work, and an old backup can be checked. Importing it and export come next.

## Using it

- The app opens on your list of entries. Tap **+** to write, or tap an entry to read it. Use the arrows to move between entries, and **Edit** to change one.
- A day can have several moods. In the Sheet they are saved in one cell, separated by commas.
- Search looks in titles, text and gratitudes. You can also filter by mood, year, or entries with photos.
- **On this day** shows what you wrote on the same date in past years, with photos.
- **Calendar** shows up to two moods for each day (+1 means one more), and a camera mark if there are photos. Days with a dashed outline are empty. Tap one to write it.
- **Settings** is the cog at the top right.

## Checking an old backup

**Settings**, then **Check old backup**, reads files from two older apps on your own device. It uploads and saves nothing. Use a PC, and choose:

- the folder of zips that the My Diary app backs up to Dropbox. One big zip with those zips inside also works
- the TXT export from the same app, to spot missing entries
- the CSV export from the gratitude app

The report shows totals per year, photos that are missing or damaged, days with two entries, empty days, and the old mood codes with dates to look up.
- Pick the date at the top. If yesterday is empty, the app reminds you.
- What you type is kept on the device as you go. Tap **Save** to send it to Google Drive.
- The status at the top tells you where your writing is:
  - **Draft**: only on this device, not saved yet.
  - **Saving…**: being sent to Google.
  - **Saved**: Google has confirmed it.
  - **Not synced**: you tapped Save, but it hasn't reached Google yet. It is sent when you're back online and connected.
  - **Needs your choice**: the day was also changed on another device. Open it to choose a version.

## How your data is protected

- **Your Google account protects your diary.** Use a strong password and 2-step verification.
- **The PIN only stops someone who is holding your unlocked phone or PC.** It is asked for when the app opens and after 5 minutes in the background. It does not protect your Google Drive.
- Drafts, photos and the copy of your diary on the device are encrypted with a key that only your PIN opens. A longer PIN is harder to guess. The app unlocks on the last digit, so the PIN screen shows how many digits your PIN has.
- **If you forget your PIN,** sign in to Google to set a new one. Anything on that device that has not synced is lost.
- The app asks Google for one permission, `drive.file`, which covers only the files the app creates. It cannot see the rest of your Drive.
- The Google access token is kept in memory only. It lasts about an hour, then you tap **Reconnect**.
- This repo and the website contain only code. The Google client ID in `docs/js/config.js` is meant to be public and only works from the site address registered with Google.

## Where your diary is

In Google Drive, in a folder called **My Diary App**: a Sheet called **My Diary**, and a **Photos** folder sorted by year and month. You can read the Sheet at any time, even without this app. Avoid renaming its tabs or column headings, because the app looks for them.

## For developers

There is nothing to install. You only need [Node.js](https://nodejs.org).

- `npm start` runs the app at http://localhost:5178 with a pretend Google, so nothing real is touched. After signing in, run `fake.seed()` in the browser console and reload to get six years of made-up entries.
- `npm test` runs the tests.
- `npm run build:sw` updates `docs/sw.js`. Run it after changing anything in `docs/`.
- `docs/` is the website, and the only folder GitHub Pages publishes. `private/` is never committed.

To set up your own copy, follow [SETUP.md](SETUP.md).
