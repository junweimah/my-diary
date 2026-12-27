# Setup

Replace `USERNAME` with your GitHub username everywhere below. Steps were checked against Google's and GitHub's documentation in December 2026; their screens may change.

## 1. GitHub

**Hide your email**
1. Open <https://github.com/settings/emails>.
2. Tick **Keep my email addresses private**.
3. If you see **Block command line pushes that expose my email**, tick that too.

**Create the repo**
1. Open <https://github.com/new>.
2. Repository name: `my-diary`.
3. Choose **Public**.
4. Leave README, .gitignore and license off.
5. Click **Create repository**.

**Turn on secret scanning**
1. In the repo, click **Settings**.
2. In the left menu, under **Security and quality**, click **Advanced Security**.
3. Next to **Secret Protection**, click **Enable** and confirm. If it is already on, leave it.
4. Next to **Push protection**, click **Enable**. If it is already on, leave it.

## 2. Google

Use the Google account that will hold the diary. In Personal mode, no other account can sign in, and this can't be changed later.

**Create the project and client ID**
1. Open <https://console.cloud.google.com/auth/overview/personal>.
2. Check the account picture at the top right is the right account.
3. Create a new project. Google may name it `personal-mode-app`, which is fine.
4. Application type: **Web application**.
5. If you see **Authorized JavaScript origins**, add `https://USERNAME.github.io` with no slash and nothing after it. Leave redirect URIs empty.
6. Leave the AI agent option unticked. Accept the terms and click **Continue**.
7. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`.
8. Ignore the **Client secret**. This app doesn't use one. Don't download, save or share it.

**Check the site address**
1. Open <https://console.cloud.google.com/auth/clients> and click your client.
2. Under **Authorized JavaScript origins**, make sure `https://USERNAME.github.io` is listed. If not, add it and click **Save**.

Google says changes can take from 5 minutes to a few hours.

**Turn on the two services**

Check your new project (often `personal-mode-app`) is selected at the top of each page, then click **Enable**:
- <https://console.cloud.google.com/apis/library/drive.googleapis.com>
- <https://console.cloud.google.com/apis/library/sheets.googleapis.com>

**If Personal mode isn't available:** open <https://console.cloud.google.com/auth/overview>, click **Get started**, choose **External**, and create a **Web application** client with the same site address. Then under **Audience**, click **Publish app**. Without that last step, Google makes you approve the app again every 7 days.

## 3. Code

1. Put the client ID in `docs/js/config.js`.
2. In the project folder, turn on the privacy check and set a private commit email:

   ```
   git config core.hooksPath .githooks
   git config user.useConfigOnly true
   git config user.name "USERNAME"
   git config user.email "ID+USERNAME@users.noreply.github.com"
   ```

3. Optional: list names and other personal words in `private/blocked-words.txt`, one per line. Any commit or push containing them is stopped.
4. Commit and push to `main`.

## 4. Publish

1. In the repo, open **Settings**, then **Pages**.
2. Under **Build and deployment**, set Source to **Deploy from a branch**.
3. Choose branch `main` and folder `/docs`, then click **Save**.
4. After a few minutes, open `https://USERNAME.github.io/my-diary/`.

## If sign-in fails

- **origin_mismatch**: the site address in Google is missing or mistyped, or the change hasn't taken effect yet.
- **client_user_mismatch**: you picked a different Google account from the one that made the project.
- **deleted_client**: Google deletes clients unused for six months. Restore it within 30 days at <https://console.cloud.google.com/apis/credentials/deleted>.
- **Not switched on in Google Cloud**: enable that service in step 2.
- **Google window doesn't open**: allow pop-ups for the site.
