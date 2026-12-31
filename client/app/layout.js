import "./globals.css";
import dynamic from "next/dynamic";
import { Inter, Source_Code_Pro } from "next/font/google";
import AppHeader from '../components/AppHeader';
import AppFooter from '../components/AppFooter';
import AppProviders from '../components/AppProviders';

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const sourceCodePro = Source_Code_Pro({
  subsets: ["latin"],
  variable: "--font-source-code",
  display: "swap",
});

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
    <html lang="en" className={`dark ${inter.variable} ${sourceCodePro.variable}`}>
      <body className="font-inter antialiased bg-gray-950 text-gray-100 min-h-screen flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:min-h-[44px] focus:inline-flex focus:items-center focus:rounded-lg focus:bg-orange-700 focus:text-white focus:text-sm focus:font-semibold focus:outline-none focus:ring-2 focus:ring-orange-300"
        >
          Skip to main content
        </a>
        <AppProviders>
          <AppHeader />

          {/* Main Content Area */}
          <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col focus:outline-none">
            {children}
          </main>

          <AppFooter />

          {/* Pending uploads UI */}
          <PendingUploads />
        </AppProviders>
      </body>
    </html>
  );
}
