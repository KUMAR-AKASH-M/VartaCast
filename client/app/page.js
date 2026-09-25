"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [isCreating, setIsCreating] = useState(true);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  
  // Mock Auth State
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [userProfile, setUserProfile] = useState(null);

  const handleGoogleLogin = () => {
    setIsLoggingIn(true);
    // Simulate network request
    setTimeout(() => {
      const profile = {
        name: "Alex Designer",
        email: "alex@example.com",
        avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex"
      };
      setUserProfile(profile);
      setName(profile.name); // Pre-fill name
      setIsLoggedIn(true);
      setIsLoggingIn(false);
    }, 1500);
  };

  const validateRoom = async (roomId) => {
    try {
      const response = await fetch(`http://localhost:5000/api/room/validate/${roomId}`);
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Error validating room:', error);
      return { valid: false, message: 'Error validating room' };
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    
    if (!name) {
      setError("Please enter your name");
      return;
    }
    
    setIsLoading(true);
    
    // Generate a random room ID if creating a new room
    const finalRoomId = isCreating ? `room-${Math.random().toString(36).substring(2, 7)}` : roomId;
    
    // Validate room if joining existing one
    if (!isCreating) {
      const validation = await validateRoom(roomId);
      if (!validation.valid) {
        setError(validation.message || "Invalid room");
        setIsLoading(false);
        return;
      }
    }
    
    // Store name in localStorage for use in the room
    localStorage.setItem("userName", name);
    
    // Navigate to the room
    router.push(`/room/${finalRoomId}`);
  };

  return (
    <div className="relative flex-1 flex items-center justify-center overflow-hidden">
      {/* Cinematic Background */}
      <div className="absolute inset-0 z-0">
        <Image 
          src="/hero-bg.jpg" 
          alt="Cinematic Podcast Studio" 
          fill
          priority
          className="object-cover object-center"
        />
        {/* Gradients to darken and tint the background */}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-gray-900/80 to-transparent"></div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#0F172A]/90 to-[#431407]/60 mix-blend-multiply"></div>
      </div>

      <div className="relative z-10 w-full max-w-5xl px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-12">
        
        {/* Left Side: Hero Text */}
        <div className="flex-1 text-center md:text-left text-white drop-shadow-lg">
          <div className="inline-block px-4 py-1.5 mb-6 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-sm font-medium tracking-wide text-orange-300">
            Next-Gen Remote Recording
          </div>
          <h1 className="text-5xl md:text-7xl font-extrabold mb-6 tracking-tight leading-tight">
            VartaCast <br/> 
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-red-500">
              Studio
            </span>
          </h1>
          <p className="text-lg md:text-xl text-gray-300 mb-8 max-w-lg mx-auto md:mx-0 leading-relaxed font-light">
            Capture cinematic quality remote podcasts. High-fidelity audio, pristine local video recording, and real-time cloud composition. 
          </p>
          
          <div className="flex items-center justify-center md:justify-start space-x-6 text-sm text-gray-400">
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-green-500 mr-2"></div> 4K Local Recording
            </div>
            <div className="flex items-center">
              <div className="w-2 h-2 rounded-full bg-orange-500 mr-2"></div> Cloud Mixing
            </div>
          </div>
        </div>
        
        {/* Right Side: Glassmorphism Form */}
        <div className="w-full max-w-md">
          <div className="backdrop-blur-xl bg-white/10 border border-white/20 p-8 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.36)] relative overflow-hidden">
            {/* Subtle glow behind form */}
            <div className="absolute -top-20 -right-20 w-40 h-40 bg-orange-500 rounded-full mix-blend-screen filter blur-[50px] opacity-30"></div>
            <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-blue-500 rounded-full mix-blend-screen filter blur-[50px] opacity-30"></div>

            <div className="relative z-10">
              {!isLoggedIn ? (
                <div className="flex flex-col items-center justify-center py-6 animate-fade-in-up">
                  <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-6 border border-white/20">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-8 h-8">
                      <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
                      <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
                      <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"/>
                      <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold text-white mb-2">Welcome to VartaCast</h2>
                  <p className="text-gray-400 text-sm text-center mb-8">Sign in to start recording your next high-quality remote podcast.</p>
                  
                  <button
                    onClick={handleGoogleLogin}
                    disabled={isLoggingIn}
                    className="w-full relative flex justify-center items-center py-3 px-4 border border-white/20 text-sm font-semibold rounded-xl text-white bg-white/5 hover:bg-white/10 focus:outline-none transition-all shadow-lg"
                  >
                    {isLoggingIn ? (
                      <span className="flex items-center">
                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Authenticating...
                      </span>
                    ) : (
                      <span className="flex items-center">
                        <svg className="w-5 h-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                        </svg>
                        Continue with Google
                      </span>
                    )}
                  </button>
                </div>
              ) : (
                <div className="animate-fade-in-up">
                  {/* User Profile Header */}
                  <div className="flex items-center mb-6 p-3 bg-white/5 border border-white/10 rounded-2xl">
                    <img src={userProfile?.avatar} alt="Avatar" className="w-12 h-12 rounded-full border-2 border-orange-500 bg-indigo-900" />
                    <div className="ml-4 flex-1">
                      <p className="text-sm font-semibold text-white">{userProfile?.name}</p>
                      <p className="text-xs text-gray-400">{userProfile?.email}</p>
                    </div>
                    <button onClick={() => setIsLoggedIn(false)} className="text-xs text-gray-400 hover:text-white px-3 py-1 border border-white/10 rounded-lg hover:bg-white/10 transition-colors">
                      Logout
                    </button>
                  </div>

                  <div className="flex mb-8 border-b border-white/10">
                    <button
                      className={`flex-1 pb-3 text-center text-sm font-semibold transition-all duration-300 ${isCreating ? "border-b-2 border-orange-500 text-white" : "text-gray-400 hover:text-gray-200"}`}
                      onClick={() => setIsCreating(true)}
                    >
                      Create Studio
                    </button>
                    <button
                      className={`flex-1 pb-3 text-center text-sm font-semibold transition-all duration-300 ${!isCreating ? "border-b-2 border-orange-500 text-white" : "text-gray-400 hover:text-gray-200"}`}
                      onClick={() => setIsCreating(false)}
                    >
                      Join Studio
                    </button>
                  </div>
                  
                  <form onSubmit={handleSubmit} className="space-y-6">
                    {!isCreating && (
                      <div className="animate-fade-in-up">
                        <label htmlFor="roomId" className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-2">
                          Studio ID
                        </label>
                        <input
                          type="text"
                          id="roomId"
                          value={roomId}
                          onChange={(e) => setRoomId(e.target.value)}
                          className="w-full bg-gray-900/50 border border-white/10 text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all placeholder-gray-500"
                          placeholder="e.g. room-abcde"
                          required
                        />
                      </div>
                    )}
                    
                    {error && (
                      <div className="p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-200 text-sm flex items-center">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        {error}
                      </div>
                    )}
                    
                    <button
                      type="submit"
                      className="w-full group relative flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-400 hover:to-red-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 focus:ring-offset-gray-900 transition-all shadow-[0_0_20px_rgba(249,115,22,0.4)] hover:shadow-[0_0_30px_rgba(249,115,22,0.6)]"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <span className="flex items-center">
                          <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Connecting...
                        </span>
                      ) : (
                        <span className="flex items-center">
                          {isCreating ? "Create & Enter Studio" : "Enter Studio"}
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 ml-2 group-hover:translate-x-1 transition-transform" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
                          </svg>
                        </span>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
