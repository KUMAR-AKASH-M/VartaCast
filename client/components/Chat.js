"use client";

import { useState, useEffect, useRef } from 'react';

export default function Chat({ 
  messages, 
  unreadCount = 0,
  sendMessage,
  markMessagesAsRead,
  userName = 'You',
  isHost = false,
  hostOnlyChat = false
}) {
  const [message, setMessage] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Focus input when chat is opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Mark messages as read when chat is opened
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

  const toggleChat = () => {
    setIsOpen(!isOpen);
    if (!isOpen && markMessagesAsRead) {
      markMessagesAsRead();
    }
  };

  const canSendMessages = isHost || !hostOnlyChat;

  return (
    <div className="fixed bottom-4 right-4 flex flex-col items-end z-10">
      {/* Chat button with unread indicator */}
      <button
        className="bg-white shadow-lg rounded-full p-3 hover:bg-gray-100 relative"
        onClick={toggleChat}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-6 w-6 text-indigo-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs w-5 h-5 flex items-center justify-center rounded-full">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Chat panel */}
      {isOpen && (
        <div className="bg-white rounded-lg shadow-lg w-80 md:w-96 mb-2 flex flex-col overflow-hidden">
          <div className="p-3 bg-indigo-600 text-white flex justify-between items-center">
            <h3 className="font-medium">Chat</h3>
            {isHost && hostOnlyChat && (
              <span className="text-xs bg-indigo-500 px-2 py-1 rounded">Host Only</span>
            )}
            <button onClick={toggleChat} className="text-white hover:text-gray-200">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          
          {/* Messages area */}
          <div className="flex-1 p-3 overflow-y-auto max-h-80 min-h-[200px]">
            {messages.length === 0 ? (
              <div className="text-center text-gray-500 py-8">
                <p>No messages yet</p>
                <p className="text-sm">
                  {canSendMessages 
                    ? "Send a message to start the conversation"
                    : "Only the host can send messages in this room"}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {messages.map((msg) => (
                  <div
                    key={`${msg.senderId}-${msg.timestamp}`}
                    className={`p-2 rounded-lg max-w-[85%] ${
                      msg.isLocal
                        ? "bg-indigo-100 ml-auto"
                        : "bg-gray-100"
                    }`}
                  >
                    <p className="text-xs text-gray-600 mb-1">
                      {msg.isLocal ? 'You' : msg.senderName}
                    </p>
                    <p className="break-words">{msg.text}</p>
                    <p className="text-xs text-gray-500 text-right mt-1">
                      {new Date(msg.timestamp).toLocaleTimeString([], { 
                        hour: '2-digit', 
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
          
          {/* Message input */}
          {canSendMessages ? (
            <form onSubmit={handleSubmit} className="p-2 border-t">
              <div className="flex">
                <input
                  ref={inputRef}
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 border rounded-l-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={!message.trim()}
                  className={`px-3 py-2 rounded-r-md ${
                    message.trim()
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-300 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L12.586 11H5a1 1 0 110-2h7.586l-2.293-2.293a1 1 0 010-1.414z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3 border-t text-center text-sm text-gray-500 bg-gray-50">
              Only the host can send messages in this room
            </div>
          )}
        </div>
      )}
    </div>
  );
}
