# Database

SkillSwap uses MongoDB through Mongoose. Configure `MONGO_URI` in `backend/.env` using your MongoDB Atlas connection string and the database name `skillswap`.

Collections/models:
- `users` — student and mentor profiles
- `sessions` — booked, completed and cancelled sessions
- `transactions` — credits spent, earned and refunded
- `projects` — project details and member references

There is no SQLite database or `sql.js` dependency in this version.
