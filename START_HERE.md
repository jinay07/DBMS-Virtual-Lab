# 🚀 How to Start the Application

## Quick Start (Recommended)

Run both frontend and backend together:

```bash
npm run dev
```

This starts:
- **Frontend** at http://localhost:3000
- **Backend** at http://localhost:5000

---

## Separate Start (Alternative)

If you need to run them separately:

### Terminal 1 - Backend Server
```bash
cd server
npm start
```

### Terminal 2 - Frontend React App
```bash
npm start
```

---

## About the Firebase API in Console

**Don't worry about this:**
```
https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=...
```

✅ **This is SAFE and NORMAL**
- Firebase API keys in URLs are meant to be public
- They're just identifiers, not secrets
- Security comes from Firebase Security Rules, not hiding the key
- Google designed it this way intentionally

**Only this was a problem (now fixed):**
```
https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=...
```

✅ **Now fixed** - Gemini calls go through your secure backend proxy at `localhost:5000`

---

## Troubleshooting

**Error: "Cannot connect to backend server"**
- Make sure you ran `npm run dev` (not `npm start dev`)
- Or start backend manually: `cd server && npm start`

**Port already in use**
- Frontend (3000): Kill other React apps
- Backend (5000): Change port in `server/.env`
