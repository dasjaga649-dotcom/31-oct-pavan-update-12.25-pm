import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import type { MessageType } from "@/components/chat/Message";

interface ChatResponse {
  reply: string;
  timestamp: string;
}

export function useChat() {
  const [messages, setMessages] = useState<MessageType[]>([]);

  const chatMutation = useMutation({
    mutationFn: async (userMessage: string): Promise<ChatResponse> => {
      console.debug('[useChat] mutationFn called with:', userMessage);
      const response = await apiRequest("POST", "/api/visa/chat", { userMessage });
      return response.json();
    },
    onSuccess: (data, userMessage) => {
      console.debug('[useChat] onSuccess', data, userMessage);
      // Add AI response message
      const aiMessage: MessageType = {
        id: `ai-${Date.now()}`,
        text: data.reply,
        isUser: false,
        timestamp: new Date(data.timestamp),
      };
      setMessages(prev => [...prev, aiMessage]);
    },
    onError: (error) => {
      console.error("Chat error:", error);
      // Add error message
      const errorMessage: MessageType = {
        id: `error-${Date.now()}`,
        text: "I apologize, but I'm experiencing technical difficulties. Please try again.",
        isUser: false,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    },
  });

  const sendMessage = (text: string) => {
    if (!text.trim()) return;

    // Add user message immediately
    const userMessage: MessageType = {
      id: `user-${Date.now()}`,
      text: text.trim(),
      isUser: true,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, userMessage]);

    // Send to API
    chatMutation.mutate(text.trim());
  };

  return {
    messages,
    sendMessage,
    // Support both react-query versions: prefer isLoading, fall back to isPending
    isLoading: (chatMutation as any).isLoading || chatMutation.isPending,
    error: chatMutation.error,
  };
}
