# Firebase setup for WebToto

The page uses Firebase Authentication (anonymous accounts) and Realtime Database. Room membership, waiting/playing/finished status, password proofs, match score, ball position, and player inputs are stored in Firebase.

## One-time Firebase Console setup

1. Open **Authentication → Sign-in method** in the `WebToto` project and enable **Anonymous**.
2. Open **Realtime Database → Rules** and replace the current rules with the contents of `database.rules.json`, then publish.
3. Serve this folder from `http://localhost` or Firebase Hosting, then open `index.html`. A `file://` tab may not be accepted as an Authentication domain.

The rules require an authenticated Firebase user, permit users to read the public room list, limit room edits to the owner, let players claim one vacant seat, and restrict match inputs to members. Private room password hashes are stored separately from the public room list; clients submit a proof that the database rules compare before admitting them.

The match is currently a lightweight real-time prototype. The host simulates the ball and writes the current game state; other connected players send controls and receive the shared state. Firebase rules do not make the browser physics cheat-proof. A trusted server/Cloud Function would be needed before treating scores as competitive results.
