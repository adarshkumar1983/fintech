# DebitTrack

**DebitTrack** is a full-stack web application that automatically detects and tracks UPI, card, NEFT/IMPS, and bank account deductions by reading Indian bank transaction alert emails via the Gmail API.

---

## Folder Structure

```text
fintech/
├── .env.example
├── .gitignore
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── main.tsx
│       ├── theme.ts
│       ├── api/
│       │   └── client.ts
│       ├── components/
│       │   ├── InsightsPanel.tsx
│       │   ├── KpiCards.tsx
│       │   └── TransactionsTable.tsx
│       ├── context/
│       │   └── AuthContext.tsx
│       ├── pages/
│       │   ├── DashboardPage.tsx
│       │   └── LoginPage.tsx
│       ├── types/
│       │   └── index.ts
│       └── utils/
│           └── formatters.ts
└── server/
    ├── .env.example
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.ts
        ├── config/
        │   ├── db.ts
        │   └── env.ts
        ├── middleware/
        │   └── auth.ts
        ├── models/
        │   ├── Transaction.ts
        │   └── User.ts
        ├── routes/
        │   ├── authRoutes.ts
        │   └── transactionRoutes.ts
        ├── services/
        │   └── gmailSyncService.ts
        └── utils/
            ├── crypto.ts
            ├── crypto.test.ts
            ├── emailParser.ts
            └── emailParser.test.ts
```

---

## Google Cloud Console Setup (Testing Mode)

Follow these steps to create OAuth 2.0 credentials and enable read-only Gmail access:

### 1. Create a Google Cloud Project
1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project selector dropdown in the top bar and click **New Project**.
3. Name the project `DebitTrack` and click **Create**.
4. Ensure `DebitTrack` is selected in the top project dropdown.

### 2. Enable the Gmail API
1. In the left sidebar, navigate to **APIs & Services → Library**.
2. Search for **Gmail API**.
3. Click **Gmail API** and click **Enable**.

### 3. Configure the OAuth Consent Screen (Testing Mode)
1. Navigate to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**).
2. Choose **External** as the User Type and click **Create**.
3. Fill in the required App Information:
   - **App name:** `DebitTrack`
   - **User support email:** your Gmail address
   - **Developer contact email:** your Gmail address
4. Click **Save and Continue**.
5. On the **Scopes** step, click **Add or Remove Scopes** and add:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
   Click **Update → Save and Continue**.
6. On the **Test users** step (while Publishing status is **Testing**):
   - Click **+ Add Users**.
   - Add the exact Gmail address(es) whose bank alert emails you want to sync (Google restricts OAuth logins in Testing mode strictly to listed test users).
   - Click **Save and Continue**.

### 4. Create OAuth 2.0 Client Credentials
1. Navigate to **APIs & Services → Credentials**.
2. Click **+ Create Credentials → OAuth client ID**.
3. Set **Application type** to **Web application** and name it `DebitTrack Web`.
4. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173`
5. Under **Authorized redirect URIs**, add:
   - `http://localhost:5001/auth/google/callback`
6. Click **Create**, then copy your **Client ID** and **Client Secret**.

---

## Local Development Setup

### 1. Prerequisites
- **Node.js** v20+
- **MongoDB** (local `mongod` instance or MongoDB Atlas connection URI)

### 2. Configure Environment Variables
Copy the example env file into `server/.env`:
```bash
cp server/.env.example server/.env
```
Generate a 32-byte (64 hex character) AES-256-GCM key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Update `server/.env` with your `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MONGODB_URI`, `JWT_SECRET`, and `ENCRYPTION_KEY`.

### 3. Install & Run
```bash
# Terminal 1 — Backend
cd server
npm install
npm run dev

# Terminal 2 — Frontend
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser and click **Sign in with Google**.

---

## Running Tests & Builds

```bash
# Backend unit tests, typecheck, and build
cd server
npm test
npm run typecheck
npm run build

# Frontend typecheck and production build
cd client
npm run typecheck
npm run build
```
