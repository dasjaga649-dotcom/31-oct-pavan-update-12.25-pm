import { useEffect, useRef, useState } from "react";
import MessageInput from "./MessageInput";
import Message from "./Message";
import TypingIndicator from "./TypingIndicator";
import { useChat } from "@/hooks/use-chat";
import { CheckCircle, Globe, BarChart3, HelpCircle } from "lucide-react";

const quickPrompts = [
  {
    icon: CheckCircle,
    title: "Check Visa Requirements",
    description: '"Do I need a visa for Japan?"',
    color: "text-primary",
    borderColor: "hover:border-primary/50",
    query: "Do I need a visa for Japan?"
  },
  {
    icon: Globe,
    title: "Explore Visa-Free Countries",
    description: '"Show me visa-free destinations"',
    color: "text-secondary",
    borderColor: "hover:border-secondary/50",
    query: "Show me visa-free destinations"
  },
  {
    icon: BarChart3,
    title: "Compare Passports",
    description: '"Compare USA vs Canada passport"',
    color: "text-accent",
    borderColor: "hover:border-accent/50",
    query: "Compare USA vs Canada passport"
  },
  {
    icon: HelpCircle,
    title: "Learn About Visa Types",
    description: '"What is an eVisa?"',
    color: "text-primary",
    borderColor: "hover:border-primary/50",
    query: "What is an eVisa?"
  }
];

export default function ChatArea() {
  const { messages, sendMessage, isLoading } = useChat();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [typingVisible, setTypingVisible] = useState(false);
  const [typingContext, setTypingContext] = useState<"chart" | "default" | null>(null);
  const prevMessagesCountRef = useRef(messages.length);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, typingVisible]);

  // Show typing indicator when a new user message is sent
  const handleQuickPrompt = (query: string) => {
    console.debug('[ChatArea] quick prompt:', query);
    setTypingVisible(true);
    // detect chart-related quick prompt and set context so TypingIndicator can show Lottie on chart interactions
    if (query.toLowerCase().includes('compare') || query.toLowerCase().includes('passport')) {
      setTypingContext('chart');
    } else {
      setTypingContext('default');
    }
    sendMessage(query);
  };

  const handleSendMessage = (message: string) => {
    console.debug('[ChatArea] send message:', message);
    setTypingVisible(true);
    // default typing context for normal messages
    setTypingContext('default');
    sendMessage(message);
  };

  // Hide typing when mutation finishes or when a new AI message appears
  useEffect(() => {
    if (!isLoading) {
      setTypingVisible(false);
      setTypingContext(null);
    }

    // If messages increased and last message is from AI, hide typing
    if (messages.length > prevMessagesCountRef.current) {
      const last = messages[messages.length - 1];
      if (last && !last.isUser) {
        setTypingVisible(false);
        setTypingContext(null);
      }
      prevMessagesCountRef.current = messages.length;
    }
  }, [isLoading, messages]);

  return (
    <main className="relative flex-1 flex flex-col overflow-hidden bg-gradient-to-br from-background via-background to-secondary/10">
      <div
        className="pointer-events-none absolute inset-0 opacity-70 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.15),transparent_55%),radial-gradient(circle_at_bottom_right,rgba(236,72,153,0.12),transparent_60%)]"
        aria-hidden
      />

      {/* Messages Container */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        <div
          className="relative z-10 flex-1 flex flex-col overflow-y-auto px-4 py-8 custom-scrollbar"
          data-testid="messages-container"
        >
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-end space-y-6">
            {/* Welcome Message - only show when no messages */}
            {messages.length === 0 && (
              <>
                <div className="text-center py-6 px-4">
                  <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-md border border-border">
                    <svg className="h-8 w-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                  </div>
                  <h2 className="mb-1 text-lg font-semibold text-foreground">Welcome to GlobalVisaAI</h2>
                  <p className="mx-auto max-w-xs text-xs text-muted-foreground">
                    Your assistant for visa requirements and travel info. Ask anything about visas or passports.
                  </p>
                </div>

                {/* Quick Prompts - pill style like sample */}
                <div className="mx-auto grid w-full max-w-3xl gap-3 grid-cols-1 sm:grid-cols-2 px-4">
                  {quickPrompts.map((prompt, index) => {
                    const Icon = prompt.icon;
                    return (
                      <button
                        key={index}
                        className={`flex items-center gap-3 rounded-full border border-border/60 bg-background/80 px-4 py-2 shadow-sm transition-transform hover:shadow-md ${prompt.borderColor}`}
                        onClick={() => handleQuickPrompt(prompt.query)}
                        data-testid={`button-quick-prompt-${index}`}
                      >
                        <div className={`flex items-center justify-center h-8 w-8 rounded-full bg-white border ${prompt.color}`}>
                          <Icon className={`h-4 w-4 ${prompt.color}`} />
                        </div>
                        <div className="text-left">
                          <p className="text-sm font-medium text-foreground">{prompt.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{prompt.description}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Messages */}
            {messages.map((message, index) => (
              <Message key={index} message={message} data-testid={`message-${index}`} />
            ))}

            {/* Typing Indicator */}
            {(isLoading || typingVisible) && <TypingIndicator />}

            <div ref={messagesEndRef} />
          </div>
        </div>
      </div>

      {/* Input Area */}
      <div className="relative z-10 border-t border-border/60 bg-card/80 backdrop-blur-xl">
        <MessageInput onSendMessage={handleSendMessage} disabled={isLoading} />
      </div>
    </main>
  );
}
