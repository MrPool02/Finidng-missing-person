import React, { useState, useEffect } from 'react';
import { Timestamp } from 'firebase/firestore';

interface CaseTimerProps {
  createdAt: Timestamp;
  status?: string;
  resolvedAt?: Timestamp;
  variant?: 'simple' | 'detailed';
}

export default function CaseTimer({ createdAt, status, resolvedAt, variant = 'simple' }: CaseTimerProps) {
  const [duration, setDuration] = useState('');

  useEffect(() => {
    const calculateDuration = () => {
      if (!createdAt) return 'Recently';
      
      const start = createdAt.toDate();
      const end = (status === 'resolved' && resolvedAt) ? resolvedAt.toDate() : new Date();
      const diff = end.getTime() - start.getTime();
      
      const seconds = Math.floor(Math.max(0, diff) / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (days > 0) {
        return `${days}d ${hours % 24}h ${variant === 'detailed' ? `${minutes % 60}m` : ''}`;
      } else if (hours > 0) {
        return `${hours}h ${minutes % 60}m ${variant === 'detailed' ? `${seconds % 60}s` : ''}`;
      } else if (minutes > 0) {
        return `${minutes}m ${seconds % 60}s`;
      } else {
        return `${seconds}s`;
      }
    };

    setDuration(calculateDuration());
    
    // Only run interval if not resolved
    if (status !== 'resolved') {
      const interval = setInterval(() => {
        setDuration(calculateDuration());
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [createdAt, status, resolvedAt, variant]);

  return (
    <span className="font-mono font-bold">
      {duration}
    </span>
  );
}
