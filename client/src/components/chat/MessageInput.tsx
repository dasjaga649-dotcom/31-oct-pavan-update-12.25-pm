import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent, KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Paperclip, Send } from "lucide-react";

interface MessageInputProps {
  onSendMessage: (message: string) => void;
  disabled?: boolean;
}

export default function MessageInput({ onSendMessage, disabled = false }: MessageInputProps) {
  const [message, setMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resetTextareaHeight = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const submitMessage = () => {
    if (disabled) return;
    const trimmed = message.trim();
    if (!trimmed) return;

    onSendMessage(trimmed);
    setMessage("");
    resetTextareaHeight();
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitMessage();
    }
  };

  const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMessage(value);

    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`;
    }
  };

  return (
    <div className="px-4 py-5">
      <div className="mx-auto w-full max-w-4xl">
        <form
          onSubmit={handleSubmit}
          className="relative rounded-2xl border border-border/60 bg-background/90 px-4 py-3 md:px-5 md:py-4 shadow-xl backdrop-blur"
        >
          <div className="flex items-end gap-3">
            <div className="relative flex-1">
              <Textarea
                ref={textareaRef}
                value={message}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask about visa requirements, compare passports, or get travel advice..."
                className="custom-scrollbar max-h-32 min-h-[48px] w-full resize-none rounded-xl border border-transparent bg-transparent px-0 py-2 text-sm leading-relaxed focus:border-transparent focus:outline-none focus:ring-0"
                rows={1}
                disabled={disabled}
                data-testid="input-message"
              />
            </div>
            <Button
              type="submit"
              disabled={!message.trim() || disabled}
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl shadow-lg transition-transform hover:scale-105"
              data-testid="button-send"
            >
              <Send className="h-5 w-5" />
            </Button>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                data-testid="button-attach"
              >
                <Paperclip className="mr-1 h-3.5 w-3.5" />
                Attach
              </Button>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                Markdown supported
              </span>
            </div>
            <p>Press Ctrl + Enter to send</p>
          </div>
        </form>
      </div>
    </div>
  );
}
