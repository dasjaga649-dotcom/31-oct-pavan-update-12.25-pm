import { Button } from "@/components/ui/button";
import { Copy, RotateCcw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useToast } from "@/hooks/use-toast";
import type { AnchorHTMLAttributes, DetailedHTMLProps, ReactNode } from "react";

export interface MessageType {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: Date;
}

interface MessageProps {
  message: MessageType;
}

type MarkdownLinkProps = DetailedHTMLProps<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  HTMLAnchorElement
> & { children: ReactNode };

type MarkdownCodeProps = {
  inline?: boolean;
  className?: string;
  children: ReactNode;
};

const LinkRenderer = ({ href, children, ...rest }: MarkdownLinkProps) => (
  <a
    href={href ?? "#"}
    {...rest}
    target="_blank"
    rel="noopener noreferrer"
    className="font-medium text-primary underline decoration-primary/60 hover:decoration-primary"
  >
    {children}
  </a>
);

const CodeRenderer = ({ inline, className, children }: MarkdownCodeProps) => {
  const content = Array.isArray(children)
    ? children.join("")
    : typeof children === "string"
    ? children
    : String(children ?? "");

  if (inline) {
    return (
      <code className={`rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground ${className ?? ""}`.trim()}>
        {content}
      </code>
    );
  }

  return (
    <pre className="bg-muted/60 rounded-lg p-4 text-sm text-foreground overflow-x-auto">
      <code className={className}>{content}</code>
    </pre>
  );
};

const markdownComponents: Components = {
  a: LinkRenderer as Components["a"],
  code: CodeRenderer as Components["code"],
};

export default function Message({ message }: MessageProps) {
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      toast({
        description: "Message copied to clipboard",
      });
    } catch (error) {
      toast({
        description: "Failed to copy message",
        variant: "destructive",
      });
    }
  };

  const handleRegenerate = () => {
    toast({
      description: "Generating a fresh answer...",
    });
  };

  if (message.isUser) {
    return (
      <div className="flex justify-end message-enter">
        <div className="max-w-[85%] md:max-w-[70%] rounded-2xl rounded-tr-sm bg-[#faefdc] text-gray-900 px-4 py-3 shadow-lg">
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.text}</p>
          <div className="mt-1 text-[10px] leading-none text-[#ffaf2b] text-right">
            {(message.timestamp instanceof Date ? message.timestamp : new Date(message.timestamp)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 message-enter">
      <div className="w-8 h-8 bg-gradient-to-br from-primary to-secondary rounded-lg flex items-center justify-center flex-shrink-0">
        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"></path>
        </svg>
      </div>
      <div className="flex-1 max-w-full space-y-2">
        <div className="w-full rounded-2xl rounded-tl-sm border border-border/70 bg-card/90 px-4 py-3 shadow-md backdrop-blur">
          <ReactMarkdown
            className="prose prose-sm max-w-none text-foreground dark:prose-invert prose-headings:font-semibold prose-headings:text-foreground prose-strong:text-foreground"
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {message.text}
          </ReactMarkdown>
        </div>
        <div className="ml-1 flex items-center gap-3 text-xs text-muted-foreground">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            data-testid="button-copy"
          >
            <Copy className="mr-1 h-3.5 w-3.5" />
            Copy
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRegenerate}
            className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            data-testid="button-regenerate"
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            Regenerate
          </Button>
        </div>
      </div>
    </div>
  );
}
