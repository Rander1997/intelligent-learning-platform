import type { Metadata } from "next";
import "./globals.css";
import NetworkStatusBanner from "../components/NetworkStatusBanner";
import KeepAliveScreens from "../components/KeepAliveScreens";
import LearnerSyncBootstrap from "../components/LearnerSyncBootstrap";
import OfflineSupport from "../components/OfflineSupport";
import AuthReturnFallback from "../components/AuthReturnFallback";

export const metadata: Metadata = {
  title: { default: "Rander | Learning Workspace", template: "%s | Rander" },
  description: "A calm, focused workspace for notes, curriculum and personal study files.",
  applicationName: "Rander",
  icons: { icon: "/rander-mark.svg", shortcut: "/rander-mark.svg", apple: "/rander-mark.svg" },
  themeColor: "#f7f8fa",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <OfflineSupport />
        <AuthReturnFallback />
        <LearnerSyncBootstrap />
        <NetworkStatusBanner />
        <KeepAliveScreens />
        {children}
      </body>
    </html>
  );
}
