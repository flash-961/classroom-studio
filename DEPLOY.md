# Deploying Classroom Studio (permanent public link)

Goal: a permanent URL like `https://classroom-studio.onrender.com` that works even when your laptop is off.

You need three free accounts: **GitHub**, **MongoDB Atlas**, **Render**. Total time ~20 minutes.

---

## 1. Push the code to GitHub

From the project folder:

```powershell
git init
git add .
git commit -m "Classroom Studio"
```

Then create an empty repository on github.com (e.g. `classroom-studio`, **private** is fine), and push:

```powershell
git remote add origin https://github.com/<your-username>/classroom-studio.git
git branch -M main
git push -u origin main
```

`.env`, `node_modules` and the local database folder are git-ignored, so secrets are not uploaded.

## 2. Create the cloud database (MongoDB Atlas, free)

1. Sign up at https://www.mongodb.com/cloud/atlas (free "M0" cluster).
2. Create a cluster → **Database Access**: add a user (username + password).
3. **Network Access**: allow `0.0.0.0/0` (or Render's IPs).
4. **Connect → Drivers**: copy the connection string, it looks like:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/classroom?retryWrites=true&w=majority`
5. Replace `USER` / `PASSWORD` and keep `/classroom` as the database name.

## 3. Deploy on Render (free)

1. Sign up at https://render.com with your GitHub account.
2. **New → Web Service** → connect your `classroom-studio` repository.
3. Settings:
   - Runtime: **Node**
   - Build command: `npm install`
   - Start command: `npm start`
   - Plan: **Free**
4. **Environment variables** (Advanced section):

| Key | Value |
|-----|-------|
| `MONGODB_URI` | your Atlas connection string |
| `JWT_SECRET` | any long random string |
| `NODE_ENV` | `production` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | `flashing679@gmail.com` |
| `SMTP_PASS` | your Gmail app password |
| `SMTP_FROM` | `Classroom Studio <flashing679@gmail.com>` |

5. Click **Create Web Service** and wait for the build (a few minutes).

## 4. Create the first admin (only once)

The cloud database starts empty, so there is no admin account yet. Pick one:

**Option A (recommended) - create a single admin locally against Atlas:**
```powershell
node scripts/create-admin.js you@school.edu "YourPassword123!" "Your Name"
```
with `MONGODB_URI` set in `.env` (or in the environment) pointing at the Atlas cluster. This adds just your admin account - no demo data.

**Option B - demo data:** set `SEED_ON_START=true` in Render, let it redeploy once, then set it back to `false` and redeploy (otherwise every restart wipes and re-seeds the database).
Seed accounts: admin@classroom.local / Admin12345! · teacher@classroom.local / Teacher12345!

## 5. Share the link

Render gives you a permanent URL such as `https://classroom-studio.onrender.com`. Anyone on any device can open it.

Notes:
- The free plan sleeps after ~15 minutes of inactivity; the first visit afterwards takes ~50 seconds to wake up. The link itself is permanent.
- File uploads are stored in MongoDB GridFS, so they survive restarts.
