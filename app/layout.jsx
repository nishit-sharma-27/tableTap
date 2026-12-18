import "./globals.css";

export const metadata = {
  title: "TableTap – Restaurant & Dhaba QR Management",
  description: "QR ordering, kitchen display, billing and GST tools for restaurants",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
