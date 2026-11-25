import "./globals.css";
export const metadata = { title: "העוזר האישי", manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "העוזר", statusBarStyle: "black-translucent" }, icons: { apple: "/icon-180.png" } };
export const viewport = { themeColor: "#0b1020", viewportFit: "cover", width: "device-width", initialScale: 1, maximumScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="he" dir="rtl"><body>{children}</body></html>;
}
