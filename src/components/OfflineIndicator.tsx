import React, { useState, useEffect } from 'react';
import { WifiOff, Wifi } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
    const [isOnline, setIsOnline] = useState<boolean>(() => {
        return typeof navigator !== 'undefined' ? navigator.onLine : true;
    });
    const [showReconnected, setShowReconnected] = useState(false);

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            setShowReconnected(true);
            const timer = setTimeout(() => setShowReconnected(false), 3500);
            return () => clearTimeout(timer);
        };

        const handleOffline = () => {
            setIsOnline(false);
            setShowReconnected(false);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    if (isOnline && !showReconnected) return null;

    return (
        <div className="fixed top-0 left-0 right-0 z-[300] flex justify-center pointer-events-none px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
            {!isOnline ? (
                <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-950/90 border border-red-500/50 text-red-200 text-xs font-black uppercase tracking-wider backdrop-blur-md shadow-[0_0_20px_rgba(239,68,68,0.4)] animate-in slide-in-from-top-4 duration-300">
                    <WifiOff size={14} className="text-red-400 animate-pulse" />
                    <span>Nessuna Connessione · Modalità Offline</span>
                </div>
            ) : (
                <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 text-xs font-black uppercase tracking-wider backdrop-blur-md shadow-[0_0_20px_rgba(16,185,129,0.4)] animate-in slide-in-from-top-4 fade-out duration-500">
                    <Wifi size={14} className="text-emerald-400" />
                    <span>Connessione Ristabilita</span>
                </div>
            )}
        </div>
    );
};
