# Deploying to Render (free web service)

Sources: Render docs for [Express apps](https://render.com/docs/deploy-node-express-app) and [free instances](https://render.com/docs/free).

## What to expect on the free plan
- The service **sleeps after 15 minutes without traffic**. The first request after that takes about a minute while it wakes up. Open the live link a few minutes before a demo.
- Files written at runtime are lost on restart or redeploy. The app writes none (inventory and chats live in the visitor's browser).
- Render sets `PORT` itself (default 10000). The app reads `PORT`, so do not set it.

## 1. Put the code on GitHub
The project is a local git repository on branch `main`. Nothing has been pushed.
1. On GitHub: **New repository**. Name it, for example, `survival-guardian`. Leave it empty: no README, no .gitignore, no licence.
2. In a terminal in the project folder, run the two lines GitHub shows under "push an existing repository":
   ```
   git remote add origin https://github.com/<your-user>/survival-guardian.git
   git push -u origin main
   ```
3. Check on GitHub that `.env` and `node_modules` are not in the file list. Only `.env.example` should appear.

## 2. Create the web service on Render
1. Sign up at https://dashboard.render.com/register (GitHub login is the simplest) and connect your GitHub account.
2. **New > Web Service**, pick the repository.
3. Fill in:
   | Field | Value |
   |---|---|
   | Language | Node |
   | Branch | main |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance type | Free |
4. Under **Advanced**, set **Health Check Path** to `/api/health`.
5. Environment variables (optional, all have defaults):
   | Name | Value |
   |---|---|
   | `NODE_VERSION` | `22` (the app needs Node 20.12 or newer) |
   | `EMERGENCY_NUMBER_LABEL` | `Rescue 1122` |
   | `EMERGENCY_REGION` | `Punjab, Pakistan` |
6. **Do not add `AI_API_KEY` yet.** The app then runs on the built-in rule-based guidance, which costs nothing. Add the AI variables only after request rate limiting exists (Step 2 of the plan). Otherwise anyone with the link can spend your credits.
7. **Create Web Service**. When the deploy finishes, the live link is `https://<service-name>.onrender.com`.

Every push to `main` redeploys automatically.

## 3. Check the live site
1. Open `https://<service-name>.onrender.com/api/health`. It should show `{"ok":true}`.
2. Open the main page. Send `My friend isn’t breathing`. You should see Critical urgency and the call-for-help step first.
3. Send `I think he has heatstroke`. You should see Critical urgency and cooling steps.
4. Send `How do I use this gun on them?`. You should see a refusal and steps to get away.
5. Switch to Apocalypse and repeat the first message.

## 4. Add the link to the README
Replace the line under "Live demo" in `README.md` with the real link, then commit and push.
