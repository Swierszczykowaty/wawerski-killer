import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "./toast";

// Fraunces z zaokrąglonymi szeryfami (oś SOFT) – mniej ostry niż klasyczny krój książkowy.
const display = Fraunces({
  subsets: ["latin", "latin-ext"],
  axes: ["SOFT", "opsz"],
  variable: "--font-display",
});

const body = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
});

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
    <html lang="pl" className={`${display.variable} ${body.variable}`}>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
