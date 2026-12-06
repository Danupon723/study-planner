import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

// IBM Plex Sans Thai: ตัวอักษรไทยแบบ "ไม่มีหัว" ที่อ่านสบายบนจอเล็ก น้ำหนักตัวเลข/ละตินสม่ำเสมอกับภาษาไทย
const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Study Planner",
  description: "จัดตารางเรียนและติดตามงาน/กำหนดส่ง",
};

export const viewport: Viewport = {
  viewportFit: "cover", // ให้ env(safe-area-inset-*) ใช้ได้บนเครื่องที่มีรอยเว้า/แถบ home
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1412" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: สคริปต์ธีมตั้ง data-theme บน <html> ก่อน React hydrate
    <html lang="th" className={`${plexThai.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
