# User flows

## First-time user
1. Open the website.
2. Choose Create account.
3. Enter name, valid email format and password (minimum 8 characters).
4. API checks duplicate email and stores a bcrypt password hash.
5. MongoDB stores the account with 120 credits and a hashed password.
6. Dashboard opens with no booked sessions.

## Returning user
1. Choose Sign in.
2. Enter the registered email and password.
3. API verifies the bcrypt hash and returns a signed JWT.
4. Dashboard loads the user's saved data.

## Book a session
1. Discover a mentor.
2. Click Book session.
3. Select topic and the matching subtopic the mentor teaches.
4. Select a future date/time and mode.
5. Server checks the mentor, subtopic, date and credit balance.
6. Server deducts credits, creates the session and adds a wallet transaction.

## Teach and earn
1. A mentor sees sessions assigned to them.
2. The assigned mentor clicks Complete.
3. Server marks the session completed and credits the mentor.
4. A matching earned transaction is added to the mentor's wallet.

## Cancel a session
1. The learner opens their sessions list and selects Cancel on a booked session.
2. The server marks the session cancelled.
3. The session credits are returned to the learner and a refund transaction is added to the wallet.
