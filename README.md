# Smart Campus Portal & Helpdesk Triage (PS-02)

A beginner-friendly, full-stack Node.js + Express + Tailwind CSS campus support portal with AI triage, role-based authentication, photo evidence uploads, and integrated campus service modules.

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

## Demo Mode Credentials (Workshop Testing)

- **Student Demo 1:** `aarav.sharma@campus.edu` / `Student@123`
- **Student Demo 2:** `priya.nair@campus.edu` / `Student@123`
- **Staff / Admin Demo:** `admin.helpdesk@campus.edu` / `Staff@123`
- **IT Triage Lead Demo:** `it.lead@campus.edu` / `Staff@123`

> **Security Note:** Passwords are stored as salted `scrypt` hashes (never plain text), and sessions use HMAC-SHA256 signed `HttpOnly` cookies enforced on the Express backend. Pre-seeded demo credentials are clearly labeled as Demo Mode for workshop testing; for real campus rollout, replace local accounts with institutional SSO/OAuth2/LDAP, enable HTTPS, and use SQLite/PostgreSQL.

## Automated Tests

```bash
npm test
```
