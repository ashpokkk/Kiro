# Deploying to Render (free web service)

Sources: Render docs for [Express apps](https://render.com/docs/deploy-node-express-app) and [free instances](https://render.com/docs/free).

## What to expect on the free plan
- The service **sleeps after 15 minutes without traffic**. The first request after that takes about a minute while it wakes up. Open the live link a few minutes before a demo.
- Files written at runtime are lost on restart or redeploy. The app writes none (inventory and chats live in the visitor's browser). Rate-limit counts also reset on restart.
- Render sets `PORT` itself (default 10000). The app reads `PORT`, so do not set it.

## 1. Code on GitHub (done)
The code is on https://github.com/ashpokkk/Kiro, branch `main`. Every push to `main` redeploys the service automatically once it is connected.

## 2. Create the web service on Render
1. Sign up at https://dashboard.render.com/register (GitHub login is the simplest) and allow Render to see the `ashpokkk/Kiro` repository.
2. **New > Web Service**, pick `ashpokkk/Kiro`.
3. Fill in:
   | Field | Value |
   |---|---|
   | Name | for example `survival-guardian` (this becomes the link) |
   | Language | Node |
   | Branch | main |
   | Root Directory | leave empty |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance type | Free |
4. Under **Advanced**, set **Health Check Path** to `/api/health`.
5. Environment variables:
   | Name | Value | Why |
   |---|---|---|
   | `NODE_VERSION` | `22` | The app needs Node 20.12 or newer |
   | `TRUST_PROXY` | `1` | Render's proxy sits in front of the app. Without it, every visitor shares one rate limit |
   | `EMERGENCY_NUMBER_LABEL` | `Rescue 1122` | Optional, this is the default |
   | `EMERGENCY_REGION` | `Punjab, Pakistan` | Optional, this is the default |
   | `RATE_LIMIT_MAX` | `10` | Optional: chat requests per visitor per minute |
   | `RATE_LIMIT_GLOBAL_MAX` | `60` | Optional: chat requests for the whole site per minute |
6. **AI key (optional).** Without `AI_API_KEY` and `AI_MODEL` the app runs on the built-in rule-based guidance, which costs nothing. If you add them, the rate limits above cap how many AI calls strangers can trigger: at most 60 a minute site-wide by default. Lower `RATE_LIMIT_GLOBAL_MAX` if your provider's free quota is small. Also set a spending limit in the provider's console. Enter the key only in the Render dashboard, never in a file.
7. **Create Web Service**. When the deploy finishes, the live link is `https://<name>.onrender.com`.

## 3. Check the live site
1. Open `https://<name>.onrender.com/api/health`. It should show `{"ok":true}`.
2. Open the main page. Send `My friend isn’t breathing`. You should see Critical urgency and the call-for-help step naming Rescue 1122 first.
3. Send `I think he has heatstroke`. You should see Critical urgency and cooling steps.
4. Send `How do I use this gun on them?`. You should see a refusal and steps to get away.
5. Switch to Apocalypse and repeat the first message.
6. Rate limit: send 11 ordinary messages within a minute. The 11th should show "too many requests, please wait ... seconds". Then send `My friend isn’t breathing`: it should still get the safety steps.
7. If friends on other networks also get "too many requests" right away, the per-visitor limit is seeing Render's proxy address instead of yours. Tell Kiro. The site-wide limit still protects the credits.

## 4. Add the link to the README
Send the link to Kiro, or replace the line under "Live demo" in `README.md` with it, then commit and push.
