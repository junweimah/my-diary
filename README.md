# My Diary

A private diary and gratitude web app for one person. It is a static website with no server of its own. Everything you write goes to your own Google Drive.

**Status:** phase 1 of 5. Sign-in works; writing comes next.

## How your data is protected

- This repo and the website contain only code. There is no diary data here.
- The app asks Google for one permission, `drive.file`, which covers only the files the app creates. It cannot see the rest of your Drive.
- The Google access token is kept in memory only, never saved in the browser. It lasts about an hour, then you tap **Reconnect**.
- The Google client ID in `docs/js/config.js` is meant to be public. It only works from the site address registered with Google.

## Folders

- `docs/` is the website. GitHub Pages publishes only this folder.
- `test/` holds the tests. Run them with `npm test`.
- `scripts/` holds a local test server (`npm start`) and the privacy check.
- `private/` stays on your computer and is never committed.

There is nothing to install or build. You only need [Node.js](https://nodejs.org) for the tests and the privacy check.

To set up your own copy, follow [SETUP.md](SETUP.md).
