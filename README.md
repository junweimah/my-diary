# My Diary

A private diary and gratitude web app for one person. It is a static website with no server of its own. Everything you write goes to your own Google Drive.

**Status:** all planned phases are done.

## Using it

- The app opens on your list of entries. Tap **+** to write, or tap an entry to read it. On a PC, use **New entry** in the side menu, and entries open beside the list. Use the arrows to move between entries, and **Edit** to change one.
- A day can have several moods. In the Sheet they are saved in one cell, separated by commas.
- If yesterday is empty, a line at the top of the list lets you write it. It goes away once you have.
- Search looks in titles, text and gratitudes. On a phone it opens from the button at the top. You can also filter by mood, year, or entries with photos.
- The crossed arrows at the top of Entries open a **random day** from any year. Tap them again for another one. **Close** takes you back to where you were in the list. Every day comes up once before any repeats.
- The **star** at the top of a day makes it a favourite. Tap it again to take it back.
- **First time** keeps something you did for the first time in your life, on a line of its own. It is in the bar when you write, or beside the text on a PC. A day can have several.
- **Highlights** lists both, newest first, with each day's entry under its first time. Switch between **All**, **First times** and **Favourites**. The crossed arrows there open a random one.
- **Look through old entries**, under the list, finds first times you wrote about before. It looks for words like "first time", or words of your own, and you choose **Add** or **Skip** for each one. It works on your device, without AI. What you skipped is remembered on that device.
- **On this day** shows what you wrote on the same date in past years, with a photo. Swipe for more years.
- **Calendar** shows up to two moods for each day (+1 means one more), and a camera mark if there are photos. Days with a dashed outline are empty. Tap one to write it.
  - The colour behind a day is its mood: green for good, blue for calm, pale oat for neutral, purple for low, red for hard. A day with moods from two groups fades from one colour to the other. The key under the calendar lists which mood is in which group.
  - **Year** shows every day of a year as a small square in its mood colour. Tap a month to open it. **Photos** lists the photos by month.
  - **Moments** shows your favourites and first times as one line through the years. Favourites have a big photo. Tap a day to read it.
  - A star in the corner of a day is a favourite, and **1st** is a first time. In **Year**, **Only highlights** fades every other day.
- Writing opens with the cursor in the title. Press Enter to go to the text. On a phone, **Mood**, **Photos**, **Grateful** and **First time** sit in a bar at the bottom, and the moods you pick show above the title. On a PC they are beside the text.
- In a long entry, the line you are typing stays near the middle of the screen, with empty space under it.
- Tap the date at the top to change it. The menu tells you if yesterday is empty.
- What you type is kept on the device as you go. Tap **Save** to send it to Google Drive.
- A banner at the top says **Syncing with Google**. It turns green when Google has everything, then goes away. If something is wrong, a line under the title says so, with a button to try again.
- While you write, the status at the top tells you where your writing is:
  - **Draft**: only on this device, not saved yet.
  - **Saving…**: being sent to Google.
  - **Saved**: Google has confirmed it.
  - **Not synced**: you tapped Save, but it hasn't reached Google yet. It is sent when you're back online and connected.
  - **Needs your choice**: the day was also changed on another device. Open it to choose a version.
  - **Photos**, at the top of the calendar, shows every photo by month, newest first. Tap one to open its day.
- Tap a photo in an entry to see it on the whole screen. Swipe or use the arrows for the next one, and tap the photo to hide the buttons.
- **Stats** opens with a bar of your days in each mood colour. It counts your moods, words, gratitudes, photos and streaks for a week, month, year or all time. Pick a mood to see when you had it. All of it is worked out on your device.
  - **Your moods, day by day** draws a line through your week or month. It follows the first mood you picked each day, smaller dots are the other moods of that day, and weekends are shaded. For a year or longer it counts the days in each mood colour instead.
- **Monthly recaps** sums up a month: how it felt, first times, favourite days, the days that stood out, what happened, photos and gratitudes. In the first week of a month, a card in Entries opens the recap of the month before. Every earlier month is under **Stats**, then **Monthly recaps**. Recaps are made on your device, without AI, and follow any change you make to an entry.
- **Settings** is the cog at the top right, or in the side menu on a PC. **Theme** there switches between dark, light and the same as your device. **Text size** makes everything smaller or larger. Both are remembered separately on each device.

## Showing it to someone else

The page `demo`, next to the app (`https://USERNAME.github.io/my-diary/demo`), is the same app with a made-up diary: two years in the life of an invented person, with drawings for photos. There is no sign-in and no PIN. People can write, change and delete as they like. Nothing is sent anywhere, and reloading the page starts again.

- The demo keeps everything in memory, so it doesn't touch your own diary, even in the same browser.
- Send people the demo link, not the link to the app. Your Google project may only let you sign in.
- On a device that already has the app, the first visit after an update can still show the app. Open the demo link again.

## Keeping your own copy

**Settings**, then **Export** and **Export with photos**, puts the whole diary in one zip: `diary.json` with everything, `diary.csv` and `gratitude.csv` for Excel or Google Sheets, and the photos by year. **Export text only** is quicker and much smaller.

- The zip is **not encrypted**. Anyone who has it can read your diary, so keep it somewhere private.
- Drafts that have not synced are not in it. The export reads what is saved in Google.
- A big export can take a while. Keep the app open. If your Google sign-in runs out, tap **Reconnect and continue**.
- One zip holds up to 4 GB. If your diary outgrows that, export the text and download the **Photos** folder from Google Drive.

## Importing an old diary

**Settings**, then **Old diary** and **Import old diary**, brings in backups from two older apps. Use a PC, and keep the backup files until you are happy with the result.

1. **Check.** Choose the folder of zips that the My Diary app backs up to Dropbox (one big zip with those zips inside also works), the TXT export from the same app, and the CSV export from the gratitude app. The report shows totals per year, photos that are missing or damaged, days with two entries, empty days, and which mood each old mood becomes. This step saves nothing.
2. **Try a few.** About 10 entries are picked for you, and you can change them. Look at them in the app. **Remove trial data** takes them out again.
3. **Import everything.** You can pause and continue. If the page closes or the connection drops, choose the same files again and it carries on where it stopped. Nothing is imported twice, and entries you have edited are not overwritten.
4. **Final check.** Reads the diary back from Google and compares it with the backup, entry by entry.
5. **Unused photos.** Lists photos in your Drive that no entry uses, for example after an import was interrupted. You choose which ones go to Google Drive's trash, where you can restore them for 30 days. This works without choosing the backup files again.

Good to know:

- The old app's moods become the matching moods in this app. The list is `OLD_MOODS` in `docs/js/moods.js`. Tags are left out.
- Dates are never changed for you. Entries that may be on the wrong day keep their original date and wait in **Review**, where you can keep, move, merge or edit them. Decisions can be undone until you close or lock the app.
- If you already wrote something on an imported day, both are kept until you decide.
- Entries found only in the TXT export are listed in the report but not imported. Neither are drafts, deleted entries, or a text too long for one cell in Google Sheets (50,000 characters).
- Keep the PC awake during a long import. Google sign-in lasts about an hour, then the import pauses until you tap **Reconnect and continue**.
- After 5 minutes away, the app asks for your PIN, and the import goes on behind it.

## How your data is protected

- **Your Google account protects your diary.** Use a strong password and 2-step verification.
- **The PIN only stops someone who is holding your unlocked phone or PC.** It is asked for when the app opens and after 5 minutes in the background. It does not protect your Google Drive.
- Drafts, photos and the copy of your diary on the device are encrypted with a key that only your PIN opens. A longer PIN is harder to guess. The app unlocks on the last digit, so the PIN screen shows how many digits your PIN has.
- **If you forget your PIN,** sign in to Google to set a new one. Anything on that device that has not synced is lost.
- The app asks Google for one permission, `drive.file`, which covers only the files the app creates. It cannot see the rest of your Drive.
- The Google access token is kept in memory only. It lasts about an hour, then you tap **Reconnect**.
- This repo and the website contain only code. The Google client ID in `docs/js/config.js` is meant to be public and only works from the site address registered with Google.

## Where your diary is

In Google Drive, in a folder called **My Diary App**: a Sheet called **My Diary**, and a **Photos** folder sorted by year and month. Stars and first times are in the last two columns of its **Entries** tab. You can read the Sheet at any time, even without this app. Avoid renaming its tabs or column headings, because the app looks for them.

## For developers

There is nothing to install. You only need [Node.js](https://nodejs.org).

- `npm start` runs the app at http://localhost:5178 with a pretend Google, so nothing real is touched. After signing in, run `fake.seed()` in the browser console and reload to get six years of made-up entries.
- The demo is at http://localhost:5178/demo. Its diary is in `docs/js/demo/story.js`.
- `npm test` runs the tests.
- `npm run build:sw` updates `docs/sw.js`. Run it after changing anything in `docs/`.
- `docs/` is the website, and the only folder GitHub Pages publishes. `private/` is never committed.

To set up your own copy, follow [SETUP.md](SETUP.md).
