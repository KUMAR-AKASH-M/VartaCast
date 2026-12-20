"use client";

import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function Controls({
  isMuted,
  isVideoOff,
  onToggleMute,
  onToggleVideo,
  isScreenSharing,
  onToggleScreenShare,
  isChatOpen = false,
  unreadCount = 0,
  onToggleChat,
  onLeaveStudio,
  isProducer,
  recorderSlot = null,
  mobileRecorderSlot = null,
  mobileMenuItems = []
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="bg-gray-950/90 backdrop-blur-md border border-white/15 px-2.5 py-2 sm:px-4 sm:py-3 rounded-2xl shadow-2xl"
    >
      {/* Mobile single-row transport bar (390px: 4 icon toggles + compact live cluster + overflow menu) */}
      <div className="flex sm:hidden flex-nowrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 shrink-0">
          {!isProducer && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                className={
                  isMuted
                    ? "h-9 w-9 p-0 shrink-0 bg-red-500/20 text-red-200 border-red-500/40"
                    : "h-9 w-9 p-0 shrink-0 bg-gray-800 text-gray-100 border-white/15"
                }
              >
                {isMuted ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                  </svg>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={onToggleVideo}
                aria-pressed={isVideoOff}
                aria-label={isVideoOff ? "Turn on camera" : "Turn off camera"}
                className={
                  isVideoOff
                    ? "h-9 w-9 p-0 shrink-0 bg-red-500/20 text-red-200 border-red-500/40"
                    : "h-9 w-9 p-0 shrink-0 bg-gray-800 text-gray-100 border-white/15"
                }
              >
                {isVideoOff ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                )}
              </Button>
            </>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={onToggleScreenShare}
            aria-pressed={isScreenSharing}
            aria-label={isScreenSharing ? "Stop sharing screen" : "Share screen"}
            className={
              isScreenSharing
                ? "h-9 w-9 p-0 shrink-0 bg-orange-500/20 text-orange-200 border-orange-400/40"
                : "h-9 w-9 p-0 shrink-0 bg-gray-800 text-gray-100 border-white/15"
            }
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </Button>

          {onToggleChat && (
            <Button
              type="button"
              variant="outline"
              onClick={onToggleChat}
              aria-pressed={isChatOpen}
              aria-label={isChatOpen ? "Close studio chat" : "Open studio chat"}
              className={`relative h-9 w-9 p-0 shrink-0 ${
                isChatOpen
                  ? "bg-orange-500/20 text-orange-200 border-orange-400/40"
                  : "bg-gray-800 text-gray-100 border-white/15"
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-gray-950" />
              )}
            </Button>
          )}
        </div>

        {/* Compact live recording cluster on mobile */}
        <div className="flex items-center gap-1 min-w-0 shrink-0">
          {mobileRecorderSlot}

          {(onLeaveStudio || mobileMenuItems.length > 0) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  aria-label="More studio actions"
                  className="h-9 w-9 p-0 shrink-0 bg-gray-800 text-gray-100 border-white/15"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M6 10a2 2 0 11-4 0 2 2 0 014 0zM12 10a2 2 0 11-4 0 2 2 0 014 0zM18 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top">
                {mobileMenuItems.map((item) => (
                  <DropdownMenuItem
                    key={item.key}
                    disabled={item.disabled}
                    onSelect={item.onSelect}
                    className={item.className || ""}
                  >
                    {item.label}
                  </DropdownMenuItem>
                ))}
                {mobileMenuItems.length > 0 && onLeaveStudio && <DropdownMenuSeparator />}
                {onLeaveStudio && (
                  <DropdownMenuItem
                    onSelect={onLeaveStudio}
                    className="text-red-300 focus:text-red-200 focus:bg-red-500/15"
                  >
                    Leave Studio
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Desktop / Tablet single-row transport bar */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 justify-start">
          {!isProducer && (
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onToggleMute}
                    aria-pressed={isMuted}
                    aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                    className={
                      isMuted
                        ? "bg-red-500/20 text-red-200 border-red-500/40 hover:bg-red-500/30 hover:text-red-100 h-9 px-3"
                        : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700 h-9 px-3"
                    }
                  >
                    {isMuted ? (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                          <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        <span>Unmute</span>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                        </svg>
                        <span>Mute</span>
                      </>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {isMuted ? "Microphone is muted — click to unmute" : "Microphone is live — click to mute"}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onToggleVideo}
                    aria-pressed={isVideoOff}
                    aria-label={isVideoOff ? "Turn on camera" : "Turn off camera"}
                    className={
                      isVideoOff
                        ? "bg-red-500/20 text-red-200 border-red-500/40 hover:bg-red-500/30 hover:text-red-100 h-9 px-3"
                        : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700 h-9 px-3"
                    }
                  >
                    {isVideoOff ? (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        <span>Cam Off</span>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-gray-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <span>Cam On</span>
                      </>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {isVideoOff ? "Camera is off — click to turn on" : "Camera is on — click to turn off"}
                </TooltipContent>
              </Tooltip>
            </>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                onClick={onToggleScreenShare}
                aria-pressed={isScreenSharing}
                aria-label={isScreenSharing ? "Stop sharing screen" : "Share screen"}
                className={
                  isScreenSharing
                    ? "bg-orange-500/20 text-orange-200 border-orange-400/40 hover:bg-orange-500/30 h-9 px-3"
                    : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700 h-9 px-3"
                }
              >
                {isScreenSharing ? (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    <span className="hidden md:inline">Stop Sharing</span>
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span className="hidden md:inline">Share Screen</span>
                  </>
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isScreenSharing ? "Stop sharing your screen" : "Share a tab, window, or screen"}
            </TooltipContent>
          </Tooltip>

          {onToggleChat && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onToggleChat}
                  aria-pressed={isChatOpen}
                  aria-label={isChatOpen ? "Close studio chat" : "Open studio chat"}
                  className={
                    isChatOpen
                      ? "bg-orange-500/20 text-orange-200 border-orange-400/40 hover:bg-orange-500/30 h-9 px-3"
                      : "bg-gray-800 text-gray-100 border-white/15 hover:bg-gray-700 h-9 px-3"
                  }
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <span className="hidden md:inline">Chat</span>
                  {unreadCount > 0 && (
                    <Badge variant="destructive" className="px-1.5 py-0 text-[11px] leading-tight">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open or close studio chat</TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* Unified recorder group inside the single transport bar */}
        {recorderSlot && (
          <div className="flex flex-wrap items-center gap-2 pl-3 border-l border-white/15">
            {recorderSlot}
          </div>
        )}

        {/* Muted danger Leave action so solid crimson stays strictly for active Stop All */}
        {onLeaveStudio && (
          <div className="pl-3 border-l border-white/15">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onLeaveStudio}
                  className="font-semibold h-9 px-3 border-red-500/40 bg-red-950/25 text-red-200 hover:bg-red-500/20 hover:text-red-100 hover:border-red-400/50"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>Leave</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Leave this studio session</TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </motion.div>
  );
}
