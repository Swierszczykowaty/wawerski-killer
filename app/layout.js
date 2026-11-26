import "./globals.css";
import { ToastProvider } from "./toast";

export const metadata = {
  title: "Wawerski Killer",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e0d0c",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pl">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
