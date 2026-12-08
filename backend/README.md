undefined

## Port of the Future 2027 sign-in

Configure the variables in `.env.example` in the backend deployment. Use a
private Airtable view containing only confirmed 2027 attendees. The Airtable
token should have read access only to the roster base. The backend requests only
the matching registration email and the optional name and company fields.
Use a verified Resend sender for `POF_SIGN_IN_FROM` and a randomly generated
secret of at least 32 characters for `POF_SIGN_IN_SECRET`.

Run existing database migrations before deploying. Sign-in uses the existing
verification, user, and session tables. Deploy the API and app together and
have attendees sign in again. Legacy passwords and session tokens cannot sign
in to the new API. Disable the superseded backend and protect any legacy
attendee feeds when the migration is complete. Revoke exposed Airtable tokens
and provision replacements through the server's secret settings.

In staging, verify code delivery to an approved registration address, rejection
of expired and reused codes, profile editing and opt-in directory visibility
using two test attendees, unread counts, sign-out, and presentation uploads.
