# AI Digital Identity Management System (PERN + AI)

A production-ready intelligent identity management platform. Beyond traditional password
authentication, this system continuously evaluates **who** is logging in, **from where**,
**on which device**, and **when**, then uses a **Rule-Based AI Risk Analysis Engine** to
decide whether a login should be **allowed**, **verified with an extra step**, or **blocked**.

![Workflow](docs/workflow.svg)

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Risk Engine](#risk-engine)
- [Adaptive Authentication](#adaptive-authentication)
- [Tech Stack](#tech-stack)
- [Folder Structure](#folder-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [API Reference](#api-reference)
- [Deployment](#deployment)
- [Security](#security)

---

## Features

- JWT + bcrypt authentication with refresh token rotation
- Login **context collection**: device, browser, OS, IP, geolocation
- **Rule-Based AI Risk Engine** (0–100) with adaptive authentication
  - LOW (0–30) → Security PIN (if set) or OTP
  - MEDIUM (31–70) → email alert + OTP (MFA)
  - HIGH (71–100) → high-priority alert + OTP (MFA) → **owner approval**
  - After 3 wrong OTP attempts → account locked for 15 minutes
- Trusted device / browser / location tokens
- OTP service (email, SMS, push), TOTP (authenticator app) support
- Owner approval dashboard, account blocking, auto lock after repeated failed OTPs
- Login history, risk reports, notification logs, audit logs
- Email (Nodemailer), SMS (Twilio), Push (Firebase Cloud Messaging)
- Deployment ready (Vercel + Render/Railway)

---

## Architecture

```
USER
  |
  v
React Login (Email + Password)
  |
  v
Node.js Authentication (bcrypt verify)
  |
  +-- INVALID --> log failed attempt --> reject
  |
  v VALID
Generate challenge + collect login context
  |-> Device Info | Browser | OS
  |-> Public IP   | Location (IP-geo)
  |-> Previous login history
  |-> Trusted device/browser/location check
  v
Behavior Pattern Comparison (AI)
  v
Rule-Based Risk Analysis Engine  -->  Final Risk Score (0-100)
  |-> LOW  (0-30)   --> Security PIN (if set) or OTP --> Allow
  |-> MED  (31-70)  --> Email alert + OTP (MFA) verify --> Allow
  |-> HIGH (71-100) --> High-priority alert + OTP (MFA)
  |                     -> Owner approval -> Allow / Reject
  |                     3 wrong OTPs -> account locked for 15 minutes
  v
Generate JWT -> Dashboard -> Save to PostgreSQL
  |-> Users | LoginHistory | RiskReports | TrustedDevices
  |-> ApprovalLogs | Notifications | AuditLogs
```

---

## Risk Engine

| Factor                     | Points |
| -------------------------- | ------ |
| New Device                 | +25    |
| New Browser                | +15    |
| Unknown Location           | +20    |
| Suspicious IP              | +30    |
| Unusual Login Time         | +20    |
| Multiple Failed Attempts   | +25    |
| Trusted Device             | -20    |
| Trusted Browser            | -10    |
| Trusted Location           | -10    |
| Normal User Behaviour      | -15    |

Risk levels:

- **LOW (0–30)** → allowed after Security PIN (if set) or OTP
- **MEDIUM (31–70)** → email alert + OTP (MFA) verification required
- **HIGH (71–100)** → high-priority alert + OTP (MFA), then owner approval; 3 wrong OTP attempts lock the account for 15 minutes

---

## Tech Stack

| Layer       | Technology                                                        |
| ----------- | ----------------------------------------------------------------- |
| Frontend    | React (Vite), HTML5, CSS3, JavaScript, Axios, React Router        |
| Backend     | Node.js, Express.js                                               |
| Database    | PostgreSQL (pg)                                                   |
| Auth        | JWT, bcrypt, OTP, TOTP (otplib), Trusted Device Token             |
| AI          | Rule-Based Risk Engine + Behaviour Analysis (ML-ready)            |
| Notify      | Nodemailer, Twilio SMS, Firebase Cloud Messaging                  |
| Security    | helmet, rate-limiting, Security PIN, TOTP, JWT challenge tokens     |
| Deploy      | Vercel (frontend), Render / Railway (backend)                     |

---

## Folder Structure

```
AI-Digital-Identity-Management-System/
  backend/
    config/            # DB pool, env
    database/          # PostgreSQL schema.sql
    middleware/        # auth, role, error handler, rate limiter
    models/            # DB access layer (users, history, devices, ...)
    services/          # risk engine, context, otp, email, sms, push, totp, jwt, audit
    controllers/       # request handlers
    routes/            # API routes
    utils/             # helpers
    server.js          # entry point
  frontend/
    src/
      api/             # axios client
      context/         # auth context
      components/      # reusable UI
      pages/           # all screens
      styles/          # global css
      utils/           # device fingerprint helpers
```

---

## Getting Started

### 1. Prerequisites

- Node.js ≥ 18
- PostgreSQL ≥ 13

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env        # fill values
createdb ai_digital_identity
psql -U postgres -d ai_digital_identity -f database/schema.sql
npm run seed                # creates demo owner/user accounts
npm run dev                 # http://localhost:5000
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev                 # http://localhost:5173
```

Demo accounts (created by the seed script):

| Role  | Email            | Password    |
| ----- | ---------------- | ----------- |
| Owner | owner@system.io  | Owner@12345 |
| User  | user@system.io   | User@12345  |

### 4. Tests

The suite runs against an in-memory PostgreSQL (`pg-mem`), so no live database
is required:

```bash
cd backend
npm test                # risk engine (8) + end-to-end integration (13)
npm run test:risk       # risk engine only
npm run test:integration
```

---

## Environment Variables

Backend `.env`:

```
PORT=5000
DATABASE_URL=postgres://postgres:password@localhost:5432/ai_digital_identity
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
JWT_CHALLENGE_SECRET=...
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
JWT_CHALLENGE_EXPIRES=10m

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASS=app-password
MAIL_FROM="AI Identity <you@gmail.com>"

TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=
SMS_ENABLED=false

FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
FIREBASE_DATABASE_URL=
PUSH_ENABLED=false

CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173
SUSPICIOUS_IPS=1.2.3.4,5.6.7.8
```

Frontend `.env.local`:

```
VITE_API_URL=http://localhost:5000/api
```

---

## Database Schema

7 core tables (see `backend/database/schema.sql`):

1. **users** — credentials, roles, owner flag, account status, TOTP secret, PIN
2. **login_history** — every login attempt with full context + risk score
3. **trusted_devices** — device tokens, browsers, locations
4. **risk_reports** — risk score, level, contributing factors (JSONB)
5. **approval_logs** — pending approvals for owner decision
6. **notifications** — email / SMS / push logs
7. **audit_logs** — full activity trail

Plus `otp_codes` for transient one-time passwords.

---

## API Reference

| Method | Endpoint                           | Description                            |
| ------ | ---------------------------------- | -------------------------------------- |
| POST   | `/api/auth/register`               | Register + verify email OTP            |
| POST   | `/api/auth/login`                  | Login, collect context, run risk AI    |
| POST   | `/api/auth/verify-pin`             | Verify security PIN (low risk)         |
| POST   | `/api/auth/verify-otp`             | Verify OTP (medium risk)               |
| POST   | `/api/auth/verify-totp`            | Verify authenticator app code          |
| POST   | `/api/auth/verify-biometric`       | Biometric / fingerprint confirmation   |
| POST   | `/api/auth/check-status`           | Poll challenge (owner approval state)  |
| POST   | `/api/auth/refresh`                | Refresh access token                   |
| POST   | `/api/auth/logout`                 | Logout (invalidates session)           |
| GET    | `/api/auth/me`                     | Current user                           |
| GET    | `/api/risk/current`                | Latest risk score + factors            |
| GET    | `/api/risk/history`                | Risk score history                     |
| GET    | `/api/devices`                     | Trusted devices                        |
| POST   | `/api/devices/trust`               | Mark current device trusted            |
| DELETE | `/api/devices/:id`                 | Revoke trusted device                  |
| GET    | `/api/history`                     | Login history                          |
| GET    | `/api/reports/overview`            | Security overview stats                |
| GET    | `/api/reports/download`            | Export report (JSON/CSV)               |
| GET    | `/api/approval/pending`            | Pending approvals (owner)              |
| POST   | `/api/approval/:id/decide`         | Approve / reject (owner)               |
| GET    | `/api/notifications`               | Notification log                       |
| GET    | `/api/profile`                     | Profile details                        |
| PUT    | `/api/profile`                     | Update profile                         |
| PUT    | `/api/profile/password`            | Change password                        |
| PUT    | `/api/profile/pin`                 | Set / change security PIN              |
| POST   | `/api/profile/totp/setup`          | Enable TOTP (returns secret + QR)      |
| POST   | `/api/profile/totp/verify`         | Confirm TOTP enrollment                |

Full contract per route is documented in each route file.

---

## Deployment

- **Frontend → Vercel**: import `frontend/`, build command `npm run build`, output `dist`.
- **Backend → Render / Railway**: root dir `backend`, start command `npm start`, add env vars,
  attach a managed PostgreSQL.
- **Database**: provision PostgreSQL, run `database/schema.sql`.
- Set `CORS_ORIGIN` and `VITE_API_URL` to the deployed origins.

---

## Security

- Passwords hashed with bcrypt (cost 12)
- JWT short-lived access + rotating refresh tokens
- Rate limiting on auth endpoints (express-rate-limit)
- Helmet security headers, CORS whitelisting
- OTP codes stored hashed, 5-minute expiry, single-use
- Suspicious IP block-list support + geo checks
- Full audit trail of every sensitive action
- Push/FCM payloads sent server-side only

> **Roadmap**: replace the rule-based engine with TensorFlow.js / Python ML model
> trained on `login_history` + `risk_reports` for behaviour-pattern prediction.
