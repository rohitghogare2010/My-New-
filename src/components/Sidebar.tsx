import React from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, MessageSquare, Activity, Settings, Menu, X, Shield, Cpu, Zap } from 'lucide-react';
import { useUIStore } from '../store';
import { cn } from '../utils/cn';

const Sidebar: React.FC = () => {
  const { sidebarOpen, toggleSidebar, activeView, setActiveView } = useUIStore();

  const menuItems = [
    { id: 'dashboard', label: 'DASHBOARD', icon: LayoutDashboard },
    { id: 'ai', label: 'AI CORE', icon: MessageSquare },
    { id: 'system', label: 'DIAGNOSTICS', icon: Activity },
    { id: 'settings', label: 'SETTINGS', icon: Settings },
  ] as const;

  return (
    <>
      {/* Mobile Toggle */}
      <button 
        onClick={toggleSidebar}
        className="fixed top-4 left-4 z-50 p-2 rounded-lg bg-black/50 border border-white/10 lg:hidden no-drag"
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Sidebar Container */}
      <motion.aside
        initial={false}
        animate={{ 
          width: sidebarOpen ? 280 : 80,
        }}
        className={cn(
          "h-full bg-black/40 backdrop-blur-3xl border-r border-white/10 flex flex-col z-40 transition-all duration-300 ease-in-out relative overflow-hidden no-drag",
          !sidebarOpen && "items-center"
        )}
      >
        {/* Holographic Background Effect */}
        <div className="absolute inset-0 bg-gradient-to-b from-jarvis-cyan/5 via-transparent to-jarvis-purple/5 pointer-events-none" />
        
        {/* Logo Section */}
        <div className={cn(
          "p-8 mb-8 flex items-center gap-4",
          !sidebarOpen && "p-4 justify-center"
        )}>
          <div className="relative">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-jarvis-cyan to-jarvis-purple flex items-center justify-center shadow-[0_0_20px_rgba(0,212,255,0.3)]">
              <Zap size={24} className="text-black fill-current" />
            </div>
            <div className="absolute -inset-1 bg-jarvis-cyan/20 blur-lg rounded-xl -z-10 animate-pulse" />
          </div>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="font-display font-bold text-xl tracking-tighter"
            >
              JARVIS <span className="text-jarvis-cyan">2.0</span>
            </motion.div>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-xl transition-all duration-200 group relative overflow-hidden",
                activeView === item.id 
                  ? "bg-jarvis-cyan/10 text-jarvis-cyan border border-jarvis-cyan/20" 
                  : "text-gray-500 hover:text-white hover:bg-white/5 border border-transparent"
              )}
            >
              <item.icon size={20} className={cn(
                "transition-transform group-hover:scale-110",
                activeView === item.id && "drop-shadow-[0_0_8px_rgba(0,255,255,0.5)]"
              )} />
              
              {sidebarOpen && (
                <motion.span 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="font-mono text-xs font-bold tracking-widest"
                >
                  {item.label}
                </motion.span>
              )}

              {activeView === item.id && (
                <motion.div 
                  layoutId="active-indicator"
                  className="absolute left-0 w-1 h-6 bg-jarvis-cyan rounded-r-full"
                />
              )}
            </button>
          ))}
        </nav>

        {/* Status Footer */}
        <div className={cn(
          "p-6 mt-auto border-t border-white/5 bg-black/20",
          !sidebarOpen && "p-4"
        )}>
          {sidebarOpen ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[10px] font-bold text-gray-500 tracking-widest uppercase">
                <span>SYSTEM STATUS</span>
                <span className="text-jarvis-neon">SECURE</span>
              </div>
              <div className="space-y-2">
                <StatusItem icon={Shield} label="Firewall" active />
                <StatusItem icon={Cpu} label="Neural Link" active />
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="w-2 h-2 rounded-full bg-jarvis-neon shadow-[0_0_8px_#00ff88]" />
              <Shield size={16} className="text-gray-600" />
            </div>
          )}
        </div>
      </motion.aside>
    </>
  );
};

const StatusItem = ({ icon: Icon, label, active }: { icon: any, label: string, active?: boolean }) => (
  <div className="flex items-center justify-between group cursor-default">
    <div className="flex items-center gap-2">
      <Icon size={12} className={active ? "text-jarvis-cyan" : "text-gray-600"} />
      <span className="text-[10px] font-mono text-gray-400 group-hover:text-gray-200 transition-colors">{label}</span>
    </div>
    <div className={cn(
      "w-1.5 h-1.5 rounded-full",
      active ? "bg-jarvis-neon shadow-[0_0_5px_#00ff88]" : "bg-gray-700"
    )} />
  </div>
);

export default Sidebar;
