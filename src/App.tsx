import { useEffect, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Cpu, HardDrive, MemoryStick, Activity, Shield, Zap, Globe, MessageSquare, Terminal, Settings } from 'lucide-react';
import HolographicDashboard from './components/dashboard/HolographicDashboard';
import TitleBar from './components/TitleBar';
import Sidebar from './components/Sidebar';
import StatCard from './components/dashboard/StatCard';
import ChatInterface from './components/ai/ChatInterface';
import { useUIStore, useSystemStore } from './store';

function App() {
  const { activeView } = useUIStore();
  const { fetchStats } = useSystemStore();

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 2000);
    
    return () => clearInterval(interval);
  }, [fetchStats]);

  return (
    <div className="flex flex-col h-screen bg-[#0a0a0f] text-white overflow-hidden scanlines">
      <TitleBar />
      
      <div className="flex flex-1 overflow-hidden relative">
        <Sidebar />
        
        <main className="flex-1 relative overflow-hidden">
          {/* Background 3D Scene */}
          <div className="absolute inset-0 z-0 opacity-40">
            <Canvas
              camera={{ position: [0, 0, 15], fov: 50 }}
              gl={{ antialias: true, alpha: true }}
            >
              <Suspense fallback={null}>
                <HolographicDashboard />
              </Suspense>
            </Canvas>
          </div>
          
          {/* Foreground Content */}
          <div className="relative z-10 h-full overflow-y-auto custom-scrollbar">
            <div className="max-w-7xl mx-auto">
              {activeView === 'dashboard' && <DashboardContent />}
              {activeView === 'ai' && <AIViewContent />}
              {activeView === 'system' && <SystemViewContent />}
              {activeView === 'settings' && <SettingsContent />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function DashboardContent() {
  const { stats } = useSystemStore();
  
  return (
    <div className="p-8 space-y-8 animate-fade-in">
      <header className="space-y-2">
        <h1 className="text-4xl font-display font-bold text-jarvis-cyan glow-text tracking-wider">
          SYSTEM DASHBOARD
        </h1>
        <div className="flex items-center gap-4 text-gray-400 font-mono text-sm">
          <span className="flex items-center gap-1">
            <Activity size={14} className="text-jarvis-neon" />
            LOCAL AI CORE ACTIVE
          </span>
          <span className="w-1 h-1 rounded-full bg-gray-600" />
          <span>{new Date().toLocaleDateString()}</span>
          <span className="w-1 h-1 rounded-full bg-gray-600" />
          <span>{new Date().toLocaleTimeString()}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="CPU USAGE" 
          value={`${stats?.cpu?.usage || 0}%`} 
          icon={Cpu} 
          percentage={stats?.cpu?.usage}
          color="var(--jarvis-cyan)"
          details={`${stats?.cpu?.cores || 0} Cores @ ${stats?.cpu?.speed || 0} MHz`}
        />
        <StatCard 
          title="MEMORY" 
          value={`${stats?.memory?.percentage || 0}%`} 
          icon={MemoryStick} 
          percentage={stats?.memory?.percentage}
          color="#8b5cf6"
          details={`${Math.round((stats?.memory?.used || 0) / 1024 / 1024 / 1024)}GB / ${Math.round((stats?.memory?.total || 0) / 1024 / 1024 / 1024)}GB`}
        />
        <StatCard 
          title="STORAGE" 
          value={`${stats?.disk?.percentage || 0}%`} 
          icon={HardDrive} 
          percentage={stats?.disk?.percentage}
          color="#00ff88"
          details={`${Math.round((stats?.disk?.used || 0) / 1024 / 1024 / 1024)}GB used of ${Math.round((stats?.disk?.total || 0) / 1024 / 1024 / 1024)}GB`}
        />
        <StatCard 
          title="GPU VRAM" 
          value={stats?.gpu?.vramUsed || '0 GB'} 
          icon={Zap} 
          percentage={10}
          color="#00ffff"
          details={stats?.gpu?.model || 'Detecting...'}
        />
        <StatCard 
          title="UPTIME" 
          value={stats?.uptime ? Math.floor(stats.uptime / 3600) + 'h ' + Math.floor((stats.uptime % 3600) / 60) + 'm' : '0h 0m'} 
          icon={Activity} 
          color="#ffaa00"
          details={`Platform: ${stats?.platform || 'Unknown'}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <section className="panel">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-display font-bold text-jarvis-cyan flex items-center gap-2">
                <Shield size={20} />
                SECURITY & NETWORK
              </h2>
              <span className="px-3 py-1 rounded-full bg-jarvis-neon/10 text-jarvis-neon text-xs font-mono border border-jarvis-neon/20">
                ENCRYPTED
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-black/20 border border-white/5">
                <div className="text-xs text-gray-500 mb-1">NETWORK DOWNLINK</div>
                <div className="text-xl font-mono text-jarvis-cyan">124.5 MB/s</div>
              </div>
              <div className="p-4 rounded-lg bg-black/20 border border-white/5">
                <div className="text-xs text-gray-500 mb-1">NETWORK UPLINK</div>
                <div className="text-xl font-mono text-jarvis-purple">12.8 MB/s</div>
              </div>
            </div>
          </section>

          <section className="panel">
            <h2 className="text-xl font-display font-bold text-jarvis-cyan mb-6 flex items-center gap-2">
              <Zap size={20} />
              QUICK ACCESS AGENTS
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { name: 'Coding', icon: Terminal, color: 'text-blue-400' },
                { name: 'Research', icon: Globe, color: 'text-emerald-400' },
                { name: 'Creative', icon: Zap, color: 'text-purple-400' },
                { name: 'Assistant', icon: MessageSquare, color: 'text-cyan-400' },
              ].map((agent) => (
                <button key={agent.name} className="flex flex-col items-center gap-3 p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-jarvis-cyan/30 transition-all group">
                  <agent.icon size={24} className={`${agent.color} group-hover:scale-110 transition-transform`} />
                  <span className="text-xs font-medium">{agent.name}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="panel h-full">
            <h2 className="text-xl font-display font-bold text-jarvis-cyan mb-6 flex items-center gap-2">
              <Activity size={20} />
              SYSTEM LOGS
            </h2>
            <div className="space-y-4 font-mono text-[10px]">
              {[
                { time: '12:45:01', msg: 'AI Core initialization complete', type: 'info' },
                { time: '12:45:05', msg: 'Secure vault connected', type: 'success' },
                { time: '12:46:12', msg: 'System telemetry updated', type: 'info' },
                { time: '12:48:33', msg: 'Network handshake verified', type: 'success' },
                { time: '12:50:01', msg: 'Neural engine standby', type: 'warning' },
              ].map((log, i) => (
                <div key={i} className="flex gap-3 border-l-2 border-white/10 pl-3 py-1">
                  <span className="text-gray-500">{log.time}</span>
                  <span className={log.type === 'success' ? 'text-jarvis-neon' : log.type === 'warning' ? 'text-yellow-500' : 'text-jarvis-cyan'}>
                    {log.msg}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function AIViewContent() {
  return (
    <div className="p-8 h-[calc(100vh-64px)] flex flex-col animate-fade-in space-y-6">
      <header className="space-y-2 flex-shrink-0">
        <h1 className="text-4xl font-display font-bold text-jarvis-cyan glow-text tracking-wider">
          JARVIS AI CORE
        </h1>
        <p className="text-gray-400 font-mono text-sm uppercase tracking-[0.2em]">Autonomous Multi-Agent Neural Interface</p>
      </header>
      
      <div className="flex-1 min-h-0">
        <ChatInterface />
      </div>
    </div>
  );
}

function SystemViewContent() {
  return (
    <div className="p-8 animate-fade-in space-y-8">
      <header className="space-y-2">
        <h1 className="text-4xl font-display font-bold text-jarvis-cyan glow-text tracking-wider">
          SYSTEM DIAGNOSTICS
        </h1>
        <p className="text-gray-400 font-mono text-sm">Real-time hardware & software monitoring</p>
      </header>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="panel space-y-6">
          <h3 className="text-xl font-display font-bold text-jarvis-cyan flex items-center gap-2">
            <Activity size={20} />
            CORE SERVICES
          </h3>
          <div className="space-y-3">
            <ServiceStatus name="SystemService" status="ready" />
            <ServiceStatus name="AIOSService" status="ready" />
            <ServiceStatus name="LLMService" status="ready" />
            <ServiceStatus name="SecurityAgent" status="ready" />
            <ServiceStatus name="FileIndexer" status="initializing" />
          </div>
        </div>
        
        <div className="panel space-y-6">
          <h3 className="text-xl font-display font-bold text-jarvis-cyan flex items-center gap-2">
            <Cpu size={20} />
            HARDWARE ACCELERATION
          </h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 rounded-lg bg-black/20 border border-white/5">
              <span className="text-sm">CUDA Cores</span>
              <span className="text-jarvis-neon font-mono">ACTIVE</span>
            </div>
            <div className="flex justify-between items-center p-3 rounded-lg bg-black/20 border border-white/5">
              <span className="text-sm">Neural Engine</span>
              <span className="text-jarvis-neon font-mono">READY</span>
            </div>
            <div className="flex justify-between items-center p-3 rounded-lg bg-black/20 border border-white/5">
              <span className="text-sm">VRAM Allocation</span>
              <span className="text-jarvis-cyan font-mono">4.2 GB / 12 GB</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ServiceStatus({ name, status }: { name: string; status: string }) {
  return (
    <div className="flex items-center justify-between p-4 rounded-xl bg-black/30 border border-white/5 hover:border-white/10 transition-colors">
      <span className="font-mono text-sm tracking-tight">{name}</span>
      <div className="flex items-center gap-3">
        <span className={`w-2 h-2 rounded-full ${status === 'ready' ? 'bg-jarvis-neon shadow-[0_0_8px_#00ff88]' : 'bg-yellow-500 shadow-[0_0_8px_#ffaa00] animate-pulse'}`} />
        <span className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">{status}</span>
      </div>
    </div>
  );
}

function SettingsContent() {
  return (
    <div className="p-8 animate-fade-in space-y-8">
      <header className="space-y-2">
        <h1 className="text-4xl font-display font-bold text-jarvis-cyan glow-text tracking-wider">
          SETTINGS
        </h1>
        <p className="text-gray-400 font-mono text-sm">Configure JARVIS AI OS parameters</p>
      </header>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="panel space-y-6">
          <h3 className="text-xl font-display font-bold text-jarvis-cyan flex items-center gap-2">
            <Settings size={20} />
            INTERFACE
          </h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs text-gray-500 uppercase font-bold tracking-widest">Hologram Intensity</label>
              <input type="range" className="w-full accent-jarvis-cyan" />
            </div>
            <div className="space-y-2">
              <label className="text-xs text-gray-500 uppercase font-bold tracking-widest">Theme Mode</label>
              <select className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-sm focus:outline-none focus:border-jarvis-cyan">
                <option>Cinematic Dark (Default)</option>
                <option>Iron Man Gold</option>
                <option>Cyberpunk Neon</option>
                <option>Minimalist Glass</option>
              </select>
            </div>
          </div>
        </div>
        
        <div className="panel space-y-6">
          <h3 className="text-xl font-display font-bold text-jarvis-cyan flex items-center gap-2">
            <Zap size={20} />
            AI ENGINE
          </h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs text-gray-500 uppercase font-bold tracking-widest">Primary Model</label>
              <select className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-sm focus:outline-none focus:border-jarvis-cyan">
                <option>JARVIS-CORE-V2 (Local)</option>
                <option>GPT-4o (Cloud)</option>
                <option>Claude 3.5 Sonnet (Cloud)</option>
                <option>Llama 3 70B (Ollama)</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-gray-500 uppercase font-bold tracking-widest">Voice Response</label>
              <div className="flex items-center gap-3">
                <input type="checkbox" defaultChecked className="w-4 h-4 accent-jarvis-cyan" />
                <span className="text-sm">Enable Paul Bettany Voice Synthesis</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
