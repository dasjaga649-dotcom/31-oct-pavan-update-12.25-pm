import React from "react";

export default function TypingIndicator() {
  const [srcState, setSrcState] = React.useState<'loading' | 'ok' | 'fallback'>('loading');
  const publicSrc = "/typing-animation.json";

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch(publicSrc, { cache: 'no-store' });
        if (!mounted) return;
        if (res.ok) {
          setSrcState('ok');
          return;
        }
      } catch (e) {
        // ignore
      }
      if (mounted) setSrcState('fallback');
    })();

    return () => {
      mounted = false;
    };
  }, []);

  if (srcState === 'loading') {
    return (
      <div className="w-full flex justify-center items-center message-enter z-20" data-testid="typing-indicator" aria-label="Assistant is typing (search)">
        <div className="p-2">...</div>
      </div>
    );
  }

  if (srcState === 'fallback') {
    return (
      <div className="w-full flex justify-center items-center message-enter z-20" data-testid="typing-indicator" aria-label="Assistant is typing (search)">
        <div className="typing-dots" style={{ height: 36 }}>
          <span className="dot" />
          <span className="dot" />
          <span className="dot" />
        </div>
      </div>
    );
  }

  // srcState === 'ok'
  return (
    <div className="w-full flex justify-center items-center message-enter z-20" data-testid="typing-indicator" aria-label="Assistant is typing (search)">
      <div className="flex justify-center items-center p-2">
        {/* @ts-ignore - lottie-player web component */}
        <lottie-player
          src={publicSrc}
          background="transparent"
          speed={1}
          loop
          autoplay
          style={{ width: 200, height: 200, display: 'block', borderRadius: 12 }}
        ></lottie-player>
      </div>
    </div>
  );
}
