"use client";

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';

export default function Chat({
  messages,
  unreadCount = 0,
  sendMessage,
  markMessagesAsRead,
  userName = 'You',
  isHost = false,
  hostOnlyChat = false,
  isOpen: controlledOpen,
  onToggle: controlledToggle
}) {
  const [message, setMessage] = useState('');
  const [internalOpen, setInternalOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const isControlled = typeof controlledOpen === 'boolean';
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const setOpen = (nextState) => {
    if (isControlled && controlledToggle) {
      controlledToggle(nextState);
    } else {
      setInternalOpen(nextState);
    }
    if (nextState && markMessagesAsRead) {
      markMessagesAsRead();
    }
  };

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && unreadCount > 0 && markMessagesAsRead) {
      markMessagesAsRead();
    }
  }, [isOpen, unreadCount, markMessagesAsRead]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (message.trim() && sendMessage) {
      sendMessage(message);
      setMessage('');
    }
  };

  const canSendMessages = isHost || !hostOnlyChat;

  return (
    <>
      {/* Standalone launcher only when not controlled by the bottom Controls bar */}
      {!isControlled && (
        <div className="fixed bottom-6 right-6 z-40">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(!isOpen)}
            className="rounded-full px-4 shadow-xl"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <span>Chat</span>
            {unreadCount > 0 && (
              <Badge variant="destructive" className="px-1.5 py-0 text-[11px]">
                {unreadCount > 9 ? '9+' : unreadCount}
              </Badge>
            )}
          </Button>
        </div>
      )}

      {/* Slide-over Studio Chat Sheet */}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex flex-col h-full p-0 bg-gray-900 border-white/15">
          <SheetHeader className="p-4 bg-indigo-600 text-white border-b border-white/10 flex flex-row items-center justify-between space-y-0">
            <div>
              <div className="flex items-center gap-2">
                <SheetTitle className="text-white text-base">Studio Chat</SheetTitle>
                {isHost && hostOnlyChat && (
                  <Badge className="bg-indigo-800/80 text-white border-indigo-400/30">Host Only</Badge>
                )}
              </div>
              <SheetDescription className="text-indigo-100 text-xs mt-0.5">
                Messages with everyone in this session
              </SheetDescription>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="text-white/90 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </SheetHeader>

          <div className="flex-1 p-4 overflow-y-auto bg-gray-950/70">
            {messages.length === 0 ? (
              <div className="text-center text-gray-400 py-12">
                <p className="font-medium text-gray-300">No messages yet</p>
                <p className="text-xs mt-1">
                  {canSendMessages
                    ? "Send a message to start the conversation"
                    : "Only the host can send messages in this room"}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {messages.map((msg) => (
                  <motion.div
                    key={`${msg.senderId}-${msg.timestamp}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.15 }}
                    className={`p-3 rounded-xl max-w-[85%] ${
                      msg.isLocal
                        ? "bg-indigo-600 text-white ml-auto"
                        : "bg-gray-800 text-gray-100 border border-white/10"
                    }`}
                  >
                    <p className={`text-[11px] mb-1 ${msg.isLocal ? 'text-indigo-200' : 'text-gray-400'}`}>
                      {msg.isLocal ? 'You' : msg.senderName}
                    </p>
                    <p className="text-sm break-words">{msg.text}</p>
                    <p className={`text-[10px] text-right mt-1 ${msg.isLocal ? 'text-indigo-200' : 'text-gray-400'}`}>
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </motion.div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {canSendMessages ? (
            <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 bg-gray-900">
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 bg-gray-800 border border-white/15 text-white placeholder-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <Button
                  type="submit"
                  disabled={!message.trim()}
                  size="default"
                  className="px-3"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L12.586 11H5a1 1 0 110-2h7.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </Button>
              </div>
            </form>
          ) : (
            <div className="p-3 border-t border-white/10 text-center text-xs text-gray-400 bg-gray-900">
              Only the host can send messages in this room
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
