
# TableTap deployment

## Environment variables

Set these in the deployment platform's private environment-variable settings; do not commit real values:

- `DATABASE_URL` — MySQL connection URL for `tabletap_db`.
- `SESSION_SECRET` — a unique, random secret of at least 32 characters for signed login sessions.
- `RAZORPAY_KEY_ID` — Razorpay Test or Live API key ID.
- `RAZORPAY_KEY_SECRET` — matching Razorpay API key secret.
- `RAZORPAY_WEBHOOK_SECRET` — the secret configured for the Razorpay webhook endpoint.
- `NEXT_PUBLIC_SHOW_DEMO_PIN` — optional; set to `true` only when intentionally showing the demo PIN helper.

Copy the variable names from `.env.example` into `.env` for local work and fill in values from your own database and Razorpay accounts. Do not use Test Mode keys in production.

## MySQL hosting

1. Create a MySQL 8 database and a dedicated application user with access only to that database. Enable TLS for remote connections, restrict network access to the application, and configure automated backups.
2. With Railway, provision a MySQL service and use its private connection URL when the app shares the Railway project. With DigitalOcean, create a managed MySQL cluster and allowlist the app's outbound IP. For a VPS, install and secure MySQL 8, create the database/user, require TLS for remote access, and firewall the database port to the app host.
3. Set `DATABASE_URL` and `SESSION_SECRET` in the hosting platform. Add the Razorpay variables when online payments are enabled.
4. From the project directory, apply pending schema migrations and generate Prisma Client:

   ```sh
   npx prisma migrate deploy
   npx prisma generate
   ```

5. Build and start the app:

   ```sh
   npm run build
   npm start
   ```

## Razorpay webhook

In the Razorpay Dashboard, configure a webhook pointing to:

```text
https://YOUR_PUBLIC_DOMAIN/api/payments/razorpay/webhook
```

Subscribe to the `payment.captured` event, set a strong webhook secret, and copy that exact secret to `RAZORPAY_WEBHOOK_SECRET` in the deployment environment. Use the public HTTPS URL of the deployed app; a local-only URL cannot receive Razorpay webhooks.

Keep the API key ID and API key secret from the same Razorpay mode. For initial testing, use Test Mode keys and the Test Mode webhook secret.

## Payment test steps

### Razorpay Test Mode

1. Put your own Razorpay Test Mode key ID, key secret, and webhook secret in `.env`, then start the app locally.
2. Open a restaurant QR route, enter the current table PIN, add an available dish, and open the Running Bill.
3. Choose **Pay Online (UPI / Card)**. In Razorpay Checkout, select a Test Mode UPI or card payment method and complete the test payment using the test values shown in your Razorpay account/documentation.
4. Confirm the customer view shows **PAID** and enables **View GST Receipt** / **Download GST Receipt (PDF)**. Confirm the Admin Sales & GST view lists the paid invoice and that the table is free with a rotated PIN.
5. To verify webhook fallback, configure the public HTTPS webhook URL above and `payment.captured`. Complete another test payment and close the customer page immediately; confirm the webhook settles the invoice and frees the table.

### Cash at the counter

1. Verify a table PIN, add a dish, and choose **Pay Cash at Counter / Request Bill** in the Running Bill.
2. Sign in as the restaurant owner and open Admin → Live Tables. The table should show **Bill Requested**.
3. Open that table's settlement drawer, choose **Cash**, and settle the bill.
4. Confirm the paid invoice appears in Sales & GST, the table is free, and its PIN has rotated.

For manual browser testing, stop the local server with Ctrl+C when finished; `npm run build` does not start a server.
