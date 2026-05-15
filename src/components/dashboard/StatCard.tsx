import React from 'react';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  percentage?: number;
  color?: string;
  details?: string;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon: Icon, percentage, color = 'var(--jarvis-cyan)', details }) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel group"
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-sm font-medium text-gray-400 mb-1">{title}</h3>
          <div className="text-2xl font-bold glow-text" style={{ color }}>{value}</div>
        </div>
        <div className="p-2 rounded-lg bg-black/30 border border-white/5 group-hover:border-jarvis-cyan/30 transition-colors">
          <Icon size={20} style={{ color }} />
        </div>
      </div>

      {percentage !== undefined && (
        <div className="space-y-2">
          <div className="w-full bg-black/40 rounded-full h-1.5 overflow-hidden">
            <motion.div 
              initial={{ width: 0 }}
              animate={{ width: `${percentage}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className="h-full rounded-full"
              style={{ backgroundColor: color, boxShadow: `0 0 10px ${color}` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-gray-500 font-mono">
            <span>0%</span>
            <span>{percentage}%</span>
            <span>100%</span>
          </div>
        </div>
      )}

      {details && (
        <div className="mt-3 text-xs text-gray-500 font-mono italic">
          {details}
        </div>
      )}
    </motion.div>
  );
};

export default StatCard;
