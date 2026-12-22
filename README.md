# TableTap – Restaurant & Dhaba QR Management

Next.js 14 (App Router) + Tailwind CSS 3 + lucide-react + Framer Motion.

## Local MySQL setup

This app connects to the existing MySQL 8 database `tabletap_db` through Prisma ORM 7. Set `DATABASE_URL` in the ignored `.env` file to your local MySQL connection string. Keep the password in that file and URL-encode special characters in it.

The schema was introspected with `npx prisma db pull`; regenerate the client with `npx prisma generate` after schema changes. Do not use `prisma migrate reset` against the seeded database.

## Run

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`. The seeded restaurant slug is `royal-highway-dhaba`; Table #07 uses PIN `4829`.

## Screens
| URL        | File                            | What it is                                        |
|------------|---------------------------------|---------------------------------------------------|
| /          | app/page.jsx                    | Links to all four screens                         |
| /checkin   | components/CheckInScreen.jsx    | Customer QR check-in, PIN, menu, cart |
| /order     | components/OrderApp.jsx         | Customer ordering, rounds, GST bill, UPI/cash     |
| /kds       | components/KdsScreen.jsx        | Kitchen Display System                            |
| /admin     | components/AdminPanel.jsx       | Owner admin: tables, menu, QR cards, GST sales    |

The customer menu, active sessions, bills, kitchen tickets, menu availability/prices, PIN rotation, and invoice settlement use the MySQL-backed App Router APIs. KDS and Admin data refresh every three seconds while the browser tab is visible.

The QR patterns shown in Admin are still visual placeholders and are not scannable QR codes.
