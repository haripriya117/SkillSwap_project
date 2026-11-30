# SkillSwap — MongoDB edition

SkillSwap is a credit-based peer learning platform. A user registers with an email address and password and chooses either **Mentor** or **Learner**. Mentors publish the exact future slots when they are available; learners can request only those slots. A request is not a confirmed booking until the mentor accepts it.

## Main workflows

- Account creation and sign-in using an email address; password reset by email when SMTP is configured.
- Mentor registration captures teachable skills; learner registration captures wanted skills.
- Separate mentor and learner workspaces; profile editing for both roles.
- Mentors create, edit (API), and delete available time slots. Reserved slots cannot be deleted while a learner request is awaiting a decision.
- Learners browse mentors and request a published slot. Mentors accept or decline. Declines and cancellations refund learner credits.
- Learners may request a new time for an accepted session; the mentor must accept or decline the request.
- Mentors mark accepted sessions complete and earn the session credits. Learners spend credits when requesting a session.
- In-app notifications, post-session feedback and mentor ratings.
- Project teams support create, edit, delete, join and leave operations.

## Setup

1. Install Node.js 18 or newer and MongoDB Atlas (or a local MongoDB server).
2. Open a terminal in `backend` and run `npm install`.
3. Copy `.env.example` to `.env`; set `MONGO_URI` and a long random `JWT_SECRET`.
4. Optional: configure Gmail SMTP for password-reset email. Use a Google App Password, not your normal Gmail password. Set `APP_URL` to the deployed site URL.
5. Run `npm run seed` to add demo mentor profiles and project ideas (demo password: `DemoPass123!`).
6. Run `npm run dev` and open `http://localhost:5000`.

## Password reset / Gmail

The app accepts Gmail addresses as account identifiers. It does not use Google OAuth sign-in. Password reset email uses Gmail SMTP if `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` are configured. For local development only, the API returns the reset URL in its response when SMTP is not configured. Do not run that mode in production.

## Important production notes

- Use HTTPS, a strong unique JWT secret, restricted CORS, and secure deployment secrets.
- Configure Gmail App Password or another SMTP provider; never commit `.env`.
- MongoDB transactions require a replica set (MongoDB Atlas provides one).
- Notifications currently appear in the in-app notification panel; browser push/email notifications are not enabled.


## Role-specific dashboards

After sign-in, SkillSwap opens the dashboard matching the account role. Mentor accounts manage teaching slots and learner requests; learner accounts discover mentors and request sessions. Both roles have a profile editor and a credit wallet tied to the signed-in email account. The session completion action is available only to learners, and the API enforces this restriction. Mentor profiles expose teaching skills only; learner profiles expose learning goals only.
