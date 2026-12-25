import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "منصة التعلّم الذكية",
  description: "تعلّم تفاعلي مرتبط بالمناهج الدراسية، يبدأ من العراق.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
