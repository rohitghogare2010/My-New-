import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, User, Bot, Sparkles, Terminal, Trash2 } from 'lucide-react';
import { useAIStore } from '../../store';
import { cn } from '../../utils/cn';

const ChatInterface: React.FC = () => {
  const [input, setInput] = useState('');
  const { conversation, isProcessing, sendMessage, clearHistory } = useAIStore();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [conversation]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isProcessing) {
      sendMessage(input.trim());
      setInput('');
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Bot size={20} className="text-jarvis-cyan" />
          <span className="font-display font-bold text-sm tracking-widest">LOCAL AI CORE • OFFLINE</span>
        </div>
        <button 
          onClick={clearHistory}
          className="p-2 hover:bg-white/5 rounded-lg text-gray-500 hover:text-red-400 transition-colors"
          title="Clear Conversation"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="flex-1 panel relative overflow-hidden flex flex-col min-h-0 bg-black/20 backdrop-blur-md">
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {conversation.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-50">
              <div className="relative">
                <div className="w-20 h-20 rounded-full border border-jarvis-cyan/30 animate-ping absolute inset-0" />
                <div className="w-20 h-20 rounded-full border-2 border-jarvis-cyan/20 flex items-center justify-center">
                  <Sparkles size={32} className="text-jarvis-cyan" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-display font-bold text-jarvis-cyan">JARVIS CORE ONLINE</h3>
                <p className="text-xs font-mono text-gray-500 max-w-xs mx-auto uppercase tracking-widest">
                  Ready to assist with local system operations, private research, and creative tasks.
                </p>
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {conversation.map((msg, idx) => (
                <motion.div
                  key={msg.timestamp + idx}
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={cn(
                    "flex gap-4 max-w-[85%]",
                    msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border",
                    msg.role === 'user' 
                      ? "bg-jarvis-purple/20 border-jarvis-purple/30 text-jarvis-purple" 
                      : "bg-jarvis-cyan/20 border-jarvis-cyan/30 text-jarvis-cyan"
                  )}>
                    {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div className={cn(
                    "p-4 rounded-2xl text-sm font-mono leading-relaxed",
                    msg.role === 'user'
                      ? "bg-jarvis-purple/10 text-white rounded-tr-none border border-jarvis-purple/20"
                      : "bg-jarvis-cyan/5 text-gray-200 rounded-tl-none border border-jarvis-cyan/20"
                  )}>
                    {msg.content}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
          
          {isProcessing && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex gap-4 mr-auto"
            >
              <div className="w-8 h-8 rounded-lg bg-jarvis-cyan/20 border border-jarvis-cyan/30 flex items-center justify-center text-jarvis-cyan">
                <Bot size={16} />
              </div>
              <div className="flex gap-1 items-center p-4">
                <div className="w-1.5 h-1.5 bg-jarvis-cyan rounded-full animate-bounce [animation-delay:-0.3s]" />
                <div className="w-1.5 h-1.5 bg-jarvis-cyan rounded-full animate-bounce [animation-delay:-0.15s]" />
                <div className="w-1.5 h-1.5 bg-jarvis-cyan rounded-full animate-bounce" />
              </div>
            </motion.div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 border-t border-white/10 bg-black/40">
          <form onSubmit={handleSubmit} className="relative">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isProcessing ? "Processing neural request..." : "Enter command or ask JARVIS..."}
              disabled={isProcessing}
              className="w-full bg-black/60 border border-white/10 rounded-xl py-4 px-6 pl-12 focus:outline-none focus:border-jarvis-cyan/50 focus:ring-1 focus:ring-jarvis-cyan/20 transition-all font-mono text-sm"
            />
            <Terminal size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" />
            <button
              type="submit"
              disabled={!input.trim() || isProcessing}
              className={cn(
                "absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all",
                input.trim() && !isProcessing 
                  ? "bg-jarvis-cyan text-black hover:bg-white" 
                  : "bg-white/5 text-gray-600 cursor-not-allowed"
              )}
            >
              <Send size={18} />
            </button>
          </form>
          <div className="mt-2 flex justify-between items-center px-2">
            <span className="text-[10px] text-gray-600 font-mono uppercase tracking-widest">
              SECURE LOCAL CHANNEL V2.0
            </span>
            <div className="flex gap-4">
               <span className="text-[10px] text-gray-600 font-mono flex items-center gap-1">
                 <div className="w-1 h-1 bg-jarvis-neon rounded-full" />
                 LOCAL ONLY
               </span>
               <span className="text-[10px] text-gray-600 font-mono flex items-center gap-1">
                 <div className="w-1 h-1 bg-jarvis-cyan rounded-full" />
                 OLLAMA READY
               </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatInterface;
