import "./globals.css";
import dynamic from "next/dynamic";
import AppHeader from '../components/AppHeader';
import AppProviders from '../components/AppProviders';

// Dynamically import PendingUploads to ensure it only runs on client
const PendingUploads = dynamic(() => import('../components/PendingUploadsManager'), {
  ssr: false,
});

export const metadata = {
  title: "VartaCast - Remote Recording Studio",
  description: "High-quality remote recording platform for podcasts and interviews",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased bg-gray-900 text-gray-100 min-h-screen flex flex-col">
        <AppProviders>
          <AppHeader />

          {/* Main Content Area */}
          <main className="flex-1 flex flex-col pt-16">
            {children}
          </main>

          {/* Pending uploads UI */}
          <PendingUploads />
        </AppProviders>
      </body>
    </html>
  );
}
