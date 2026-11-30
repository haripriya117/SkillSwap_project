# SkillSwap API reference

Base URL: `http://localhost:5000/api`

Authenticated routes require `Authorization: Bearer <JWT>`.

## Authentication
- `POST /auth/register` — body: `{ name, email, password, course?, year? }`; creates a user with 120 credits.
- `POST /auth/login` — body: `{ email, password }`; returns JWT and safe user object.
- `GET /auth/me` — current authenticated user.

## Users
- `GET /users/me` — current profile.
- `PATCH /users/me` — update `name`, `course`, `year`, `bio`, `teachSkills[]`, `learnSkills[]`, `availability`.
- `GET /users/me/stats` — upcoming/completed counts, credits and skill count.

## Mentors
- `GET /mentors?q=python` — discover users who have teaching skills.
- `GET /mentors/topics` — available topics and subtopics.

## Sessions
- `GET /sessions` — sessions where current user is learner or mentor.
- `POST /sessions` — `{ mentorId, topic, subtopic, scheduledAt, credits, mode?, location? }`; deducts learner credits.
- `PATCH /sessions/:id/complete` — assigned mentor completes a booked session; mentor receives credits.
- `PATCH /sessions/:id/cancel` — learner who booked the session cancels a still-booked session; credits are refunded and a wallet transaction is recorded.

## Wallet
- `GET /wallet` — current balance and transaction history.

## Projects
- `GET /projects` — list projects.
- `POST /projects` — `{ title, description, skills[], category?, capacity? }`.
- `POST /projects/:id/join` — join a project if there is space.

## Health
- `GET /health` — API status.

## Database
The backend persists data in MongoDB through Mongoose. Set `MONGO_URI` in `backend/.env` before starting the server.
