"use client";

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Send, X, MessageSquare } from 'lucide-react';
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
  onToggle: controlledToggle,
  embedded = false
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

  const panel = (
    <div className="booth flex flex-col h-full min-h-0 bg-[#171614]">
      {!embedded && (
        <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#2D2A26]">
          <div>
            <p className="text-[15px] font-semibold text-[#F5F2EB]">
              Studio Chat
              {isHost && hostOnlyChat && (
                <span className="booth-mono text-[9px] text-[#A6A096] border border-[#2D2A26] rounded-full px-2 py-0.5 ml-2 align-middle">Host only</span>
              )}
            </p>
            <p className="text-xs text-[#A6A096] mt-0.5">Messages with everyone in this session</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close chat"
            className="text-[#A6A096] hover:text-[#F5F2EB] p-1.5 rounded-full hover:bg-[#201E1B]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 min-h-0">
        {messages.length === 0 ? (
          <div className="text-center py-12">
            <p className="booth-serif text-[#A6A096] text-lg">No messages yet</p>
            <p className="text-xs text-[#9E9990] mt-1">
              {canSendMessages ? "Send a message to start the conversation" : "Only the host can send messages in this room"}
            </p>
          </div>
        ) : (
          <div>
            {messages.map((msg) => (
              <motion.div
                key={`${msg.senderId}-${msg.timestamp}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className="py-3 border-b border-[#2D2A26]"
              >
                <p className="flex items-baseline gap-2">
                  <span className="text-[13px] font-semibold text-[#F5F2EB]">{msg.isLocal ? 'You' : msg.senderName}</span>
                  <span className="booth-mono text-[10px] text-[#9E9990]">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </p>
                <p className="text-sm text-[#E8E2D6] break-words mt-0.5 leading-relaxed">{msg.text}</p>
              </motion.div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {canSendMessages ? (
        <form onSubmit={handleSubmit} className="p-3 border-t border-[#2D2A26]">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type a message…"
              aria-label="Chat message"
              className="booth-input flex-1 min-w-0 placeholder:text-[#9E9990]"
            />
            <button
              type="submit"
              disabled={!message.trim()}
              aria-label="Send message"
              className="h-10 w-10 shrink-0 grid place-items-center rounded-full bg-[#F5F2EB] text-[#171614] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      ) : (
        <div className="p-3 border-t border-[#2D2A26] text-center text-xs text-[#A6A096]">
          Only the host can send messages in this room
        </div>
      )}
    </div>
  );

  if (embedded) return panel;

  return (
    <>
      {!isControlled && (
        <div className="fixed bottom-6 right-6 z-40">
          <button type="button" onClick={() => setOpen(!isOpen)} className="booth-pill h-10 px-4 shadow-xl relative">
            <MessageSquare className="w-4 h-4" />
            <span>Chat</span>
            {unreadCount > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[#D94126]" />}
          </button>
        </div>
      )}
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex flex-col h-full p-0 bg-[#171614] border-[#2D2A26] w-[320px] max-w-[92vw]">
          <SheetHeader className="sr-only">
            <SheetTitle>Studio Chat</SheetTitle>
            <SheetDescription>Messages with everyone in this session</SheetDescription>
          </SheetHeader>
          {panel}
        </SheetContent>
      </Sheet>
    </>
  );
}
