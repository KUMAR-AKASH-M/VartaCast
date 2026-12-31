"use client";

import { Mic, MicOff, Video, VideoOff, MonitorUp, MessageSquare, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Oxide Booth transport dock: Mic/Cam/Screen left, Record center
 * (recorderSlot), Chat/Leave right. Mobile collapses to icon circles;
 * Leave + track actions move into the overflow menu there.
 */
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
  const chatButton = onToggleChat && (
    <button
      type="button"
      onClick={onToggleChat}
      aria-pressed={isChatOpen}
      aria-label={isChatOpen ? "Close studio chat" : "Open studio chat"}
      className={`booth-tbtn relative ${isChatOpen ? "active !bg-[#2D2A26] !text-[#F5F2EB] !border-[#3E3A34]" : ""}`}
    >
      <MessageSquare className="w-4 h-4" aria-hidden="true" />
      <span>Chat</span>
      {unreadCount > 0 && (
        <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-[#D94126]" aria-label={`${unreadCount} unread`} />
      )}
    </button>
  );

  return (
    <div className="booth-transport">
      <div className="flex items-center gap-2 justify-self-start min-w-0">
        {!isProducer && (
          <>
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={isMuted}
              aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
              title={isMuted ? "Microphone is muted — click to unmute" : "Microphone is live — click to mute"}
              className={`booth-tbtn ${isMuted ? "off" : ""}`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isMuted ? "Unmute" : "Mute"}</span>
            </button>
            <button
              type="button"
              onClick={onToggleVideo}
              aria-pressed={isVideoOff}
              aria-label={isVideoOff ? "Turn on camera" : "Turn off camera"}
              title={isVideoOff ? "Camera is off — click to turn on" : "Camera is on — click to turn off"}
              className={`booth-tbtn ${isVideoOff ? "off" : ""}`}
            >
              {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              <span>Cam</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onToggleScreenShare}
          aria-pressed={isScreenSharing}
          aria-label={isScreenSharing ? "Stop sharing screen" : "Share screen"}
          title={isScreenSharing ? "Stop sharing your screen" : "Share a tab, window, or screen"}
          className={`booth-tbtn ${isScreenSharing ? "active !bg-[#2D2A26] !text-[#F5F2EB] !border-[#3E3A34]" : ""}`}
        >
          <MonitorUp className="w-4 h-4" aria-hidden="true" />
          <span>{isScreenSharing ? "Stop screen" : "Screen"}</span>
        </button>
      </div>

      <div className="justify-self-center flex items-center gap-2 min-w-0">
        <span className="hidden md:flex items-center gap-2">{recorderSlot}</span>
        <span className="flex md:hidden items-center gap-2">{mobileRecorderSlot}</span>
      </div>

      <div className="flex items-center gap-2 justify-self-end">
        {chatButton}
        {onLeaveStudio && (
          <button
            type="button"
            onClick={onLeaveStudio}
            aria-label="Leave studio"
            className="booth-tbtn booth-leave"
          >
            <span>Leave</span>
          </button>
        )}
        {(onLeaveStudio || mobileMenuItems.length > 0) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More studio actions"
                className="booth-tbtn md:hidden"
              >
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="bg-[#171614] border-[#2D2A26] text-[#F5F2EB]">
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
              {mobileMenuItems.length > 0 && onLeaveStudio && <DropdownMenuSeparator className="bg-[#2D2A26]" />}
              {onLeaveStudio && (
                <DropdownMenuItem
                  onSelect={onLeaveStudio}
                  className="text-[#E0523B] focus:text-[#E0523B] focus:bg-[#3A1D18]"
                >
                  Leave Studio
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
