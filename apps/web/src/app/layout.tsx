import type { Metadata } from "next";
import "./globals.css";
import NetworkStatusBanner from "../components/NetworkStatusBanner";

export const metadata: Metadata = {
  title: { default: "راندَر | منصة التعلّم الذكي", template: "%s | راندَر" },
  description: "مساحة تعلّم ذكية تجمع المناهج والكتب والدروس والكتابة والرسم في تجربة واحدة، لكل المواد والمراحل.",
  applicationName: "راندَر",
  icons: { icon: "/rander-mark.svg", shortcut: "/rander-mark.svg", apple: "/rander-mark.svg" },
  themeColor: "#111a32",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body><NetworkStatusBanner />{children}</body>
    </html>
  );
}
