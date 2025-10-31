import { useState } from "react";
import React, { useEffect, useState } from "react";
import ChatArea from "@/components/chat/ChatArea";
import { Computer, MoreVertical } from "lucide-react";

export default function ChatPage() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [online, setOnline] = useState<boolean>(false);

  const toggleExpand = () => setIsExpanded((s) => !s);

  useEffect(() => {
    let mounted = true;
    const checkHealth = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (!mounted) return;
        setOnline(res.ok);
      } catch (e) {
        if (!mounted) return;
        setOnline(false);
      }
    };

    checkHealth();
    const id = setInterval(checkHealth, 10000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="min-h-screen bg-white">
      {/* Top Nav (fixed) */}
      <nav className="fixed top-0 left-0 w-full bg-white bg-opacity-90 backdrop-blur-sm shadow-md py-4 z-20">
        <div className="flex items-center justify-between max-w-7xl mx-auto px-4 sm:px-8">
          <h1 className="text-xl sm:text-2xl font-extrabold text-blue-800">Hutech Visa Assistance</h1>
          <div className="space-x-4 text-gray-700 font-medium text-sm sm:text-base">
            <a href="#" className="hover:text-blue-600 transition duration-150">Home</a>
            <a href="#" className="hover:text-blue-600 transition duration-150">Contact Us</a>
          </div>
        </div>
      </nav>

      {/* Main content */}
      <div id="main-content-area" className="flex flex-col-reverse md:flex-row w-full max-w-8xl mx-auto justify-between items-stretch min-h-screen pt-24 pb-4 px-4 sm:px-8 transition-all duration-300 ease-in-out">
        {/* Info panel (left) */}
        <div id="info-panel" className={`${isExpanded ? "hidden md:block" : "block"} w-full md:w-2/3 lg:w-3/5 max-w-3xl p-6 md:p-8 space-y-6 md:space-y-8 transition-all duration-300 ease-in-out` }>
          <div className="flex items-center gap-6">
            <h2 className="text-5xl font-extrabold leading-tight">
              <span className="text-blue-700">Hutech</span> – <span className="text-gray-800">Your Intelligent Visa Assistance Agent</span>
            </h2>
            <div className="flex items-center space-x-2">
              <span className={`inline-block w-3 h-3 rounded-full ${online ? 'ring-2 ring-white shadow-sm' : 'bg-red-400'}`} style={online ? { backgroundColor: '#047857' } : undefined} />
              <span className="text-sm font-medium" style={online ? { color: '#047857' } : undefined}>{online ? 'Online' : 'Offline'}</span>
            </div>
          </div>
          <p className="text-lg text-gray-600 leading-relaxed pt-2">
            Hutech helps travelers and applicants simplify every stage of their visa journey—from understanding eligibility to submitting complete documentation. Acting as a virtual consultant, our AI answers questions, compares requirements, and builds personalized timelines tailored to your immigration goals.
          </p>
        </div>

        {/* Mobile-screen / chat container (right) */}
        <div
          id="mobile-screen"
          className={`w-full ${isExpanded ? "max-w-full md:max-w-2xl h-[calc(100vh-6rem)]" : "max-w-full md:max-w-sm h-[80vh] min-h-[520px]"} bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ease-in-out md:ml-6`}
        >
          <header className="relative p-3 flex items-center justify-between shadow-lg rounded-2xl mx-4 -mt-6" style={{ backgroundColor: '#f9fbfa', color: '#111827' }}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white shadow-sm">🤖</div>
              <div className="flex flex-col">
                <h1 className="text-lg font-semibold">Pavan</h1>
                <div className="flex items-center space-x-2 text-xs">
                  <span className="w-3 h-3 rounded-full ring-2 ring-white shadow-sm" style={{ backgroundColor: '#047857' }} />
                  <span className="font-medium" style={{ color: '#047857' }}>online</span>
                </div>
              </div>
            </div>

            {/* Center badge */}
            <div className="hidden md:flex absolute left-1/2 top-0 transform -translate-x-1/2 -translate-y-1/2 bg-white px-3 py-1 rounded-full shadow-sm flex items-center gap-2 text-xs">
              <span className="font-medium">AI</span>
              <span className="px-2 py-0.5 bg-gray-100 rounded-full">Hutech</span>
            </div>

            <div className="flex items-center gap-2">
              <button id="view-toggle" onClick={toggleExpand} className="p-2 rounded-full hover:bg-gray-100 transition duration-150" title="Toggle Desktop View">
                <Computer className="w-4 h-4 text-gray-600" />
              </button>
              <button className="p-2 rounded-full hover:bg-gray-100 transition duration-150" title="More"><MoreVertical className="w-4 h-4 text-gray-600" /></button>
            </div>
          </header>

          {/* Chat messages area: reuse ChatArea which includes messages and input */}
          <div id="chat-history" className="flex-1 overflow-y-auto">
            <ChatArea />
          </div>
        </div>
      </div>
    </div>
  );
}
