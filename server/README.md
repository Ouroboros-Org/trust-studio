# Shared calendar setup

A default Vercel import runs the browser demo. Keep demonstrations separate from studio deployments. The demo writes to that browser’s IndexedDB and never calls the calendar API. It does not import data into shared mode.

## Configure a studio deployment

1. Provision PostgreSQL with support for `btree_gist`. Apply [schema.sql](schema.sql) once with a migration role. Give the app role access to the schema and only SELECT, INSERT, UPDATE and DELETE on the two studio tables. Use an encrypted connection with a trusted certificate. Prefer a pooled endpoint for Vercel Functions.
2. Run `node scripts/key.mjs` locally for each staff member. Give the generated private key to that staff member through a password manager. The script prints a second line of JSON with a digest and a studio identifier. Combine those mappings into one JSON object. Use the same identifier for staff at one location and unique identifiers for separate locations.
3. Set `DATABASE_URL` to the connection string and `STUDIO_KEYS` to the JSON object **only on the server**. Set `VITE_STUDIO_MODE=shared` at build time and runtime. Set `VITE_STUDIO_TIMEZONE` to the studio's IANA time zone in both environments. It defaults to Europe/Berlin. Use a separate deployment per time zone. Leave the database and keys out of untrusted previews.
4. Redeploy after configuration changes. A shared build requires the API and shows sign-in if it cannot load a session. The static Vite preview alone cannot run the server. Revoke a key by removing its digest and redeploying. Deleting its session rows also invalidates existing cookies immediately.
5. Sign in on two test devices. Save a sample booking with an agreed preview, then check availability, conflict rejection, rescheduling, client search and deletion across devices. Sign out after each shift.

The API requires same-origin JSON POST requests. A random secure HttpOnly cookie identifies an eight-hour session. A tab-specific check rejects writes if a different staff login replaced the cookie. The server derives studio membership from the current key mapping. A database exclusion constraint prevents overlapping slots even on concurrent requests. Revision checks reject stale edits. Every staff key at a studio can read and modify that studio's appointments.

## Data handling

The working photo and scan frames stay on the device. Only the rendered JPEG can be saved with a booking. A client photo starts unchecked. Staff can remove an attached photo during an edit or delete the entire appointment. Lists omit private notes and preview bytes. The message and calendar exports omit notes, and sending requires a user action.

Before a live rollout, agree the studio's consent and retention process, backup expiry, staff offboarding, monitoring and restore procedure. Apply hosting rate limits to sign-in. Test with sample records first. The template supplies no live stock feed, client messaging provider or role hierarchy.
