"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [username, setUsername] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const storedUsername = localStorage.getItem("username");
    
    if (!storedUsername) {
      router.push("/");
    } else {
      setUsername(storedUsername);
      
      // Basic route protection
      if (storedUsername === "meter" && (pathname === "/dashboard" || pathname.startsWith("/dashboard/ont"))) {
        router.push("/dashboard/meter");
      } else if (storedUsername === "ont" && (pathname === "/dashboard" || pathname.startsWith("/dashboard/meter"))) {
        router.push("/dashboard/ont");
      }
    }
  }, [router, pathname]);

  const handleLogout = () => {
    localStorage.removeItem("username");
    router.push("/");
  };

  // Prevent flash of content before checking auth
  if (!isMounted || !username) {
    return null; 
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-blue-600 text-white shadow-lg z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-20 items-center">
            <div className="flex items-center">
              <Link 
                href={username === "admin" ? "/dashboard" : username === "ont" ? "/dashboard/ont" : "/dashboard/meter"} 
                className="group flex items-center gap-4 transition-all hover:translate-x-1"
              >
                {/* Modern Logo Container */}
                <div className="bg-white/95 p-2.5 rounded-2xl shadow-sm border border-white/20 group-hover:shadow-xl group-hover:scale-[1.02] transition-all duration-300 flex items-center justify-center">
                  <Image
                    src="/logo.jpg"
                    alt="ITEC Logo"
                    width={140}
                    height={40}
                    priority
                    className="object-contain h-9 w-auto"
                  />
                </div>
                
                {/* Branding Text & Badge */}
                <div className="hidden sm:flex flex-col border-l border-white/20 pl-4">
                  <span className="text-[10px] font-black text-blue-200 uppercase tracking-[0.2em] leading-tight">
                    ITEC Dashboard
                  </span>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse shadow-[0_0_8px_rgba(74,222,128,0.6)]"></div>
                    <span className="bg-white/10 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-lg uppercase backdrop-blur-md border border-white/10 shadow-sm">
                      {username} Access
                    </span>
                  </div>
                </div>
              </Link>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={handleLogout}
                className="bg-white/10 hover:bg-white/20 text-white px-5 py-2 rounded-xl text-sm font-bold transition-all border border-white/20 backdrop-blur-md shadow-sm active:scale-95"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>
      
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
