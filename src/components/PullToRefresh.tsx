import React, { useState, useRef, useCallback } from 'react';
import { Loader2, ArrowDown } from 'lucide-react';
import { haptics } from '../utils/haptics';

interface PullToRefreshProps {
    onRefresh: () => Promise<void> | void;
    children: React.ReactNode;
}

const PULL_THRESHOLD = 65;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
    const [pullDistance, setPullDistance] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const startYRef = useRef(0);
    const isPullingRef = useRef(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const handleTouchStart = (e: React.TouchEvent) => {
        if (isRefreshing || e.touches.length !== 1) return;

        // Do not intercept if touch started inside a fixed modal/overlay or scrolled container
        let node = e.target as HTMLElement | null;
        if (node?.closest('.fixed')) return;
        while (node && node !== containerRef.current) {
            if (node.scrollTop > 0) return;
            node = node.parentElement;
        }

        // Only allow pull-to-refresh if user is at the very top of scroll
        const scrollEl = containerRef.current?.closest('.overflow-y-auto') || window;
        const currentScroll = 'scrollTop' in scrollEl ? scrollEl.scrollTop : window.scrollY;

        if (currentScroll <= 0) {
            startYRef.current = e.touches[0].clientY;
            isPullingRef.current = true;
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isPullingRef.current || isRefreshing) return;
        if (e.touches.length !== 1) {
            isPullingRef.current = false;
            setPullDistance(0);
            return;
        }
        const currentY = e.touches[0].clientY;
        const diff = currentY - startYRef.current;

        if (diff < -8) {
            // User is scrolling down; cancel pull-to-refresh immediately
            isPullingRef.current = false;
            if (pullDistance > 0) setPullDistance(0);
            return;
        }

        if (diff > 0) {
            // Logarithmic/resistance formula so it feels natural
            const distance = Math.min(90, Math.pow(diff, 0.85) * 1.5);
            setPullDistance(distance);
        }
    };

    const handleTouchEnd = useCallback(async () => {
        if (!isPullingRef.current || isRefreshing) return;
        isPullingRef.current = false;

        if (pullDistance >= PULL_THRESHOLD) {
            setIsRefreshing(true);
            setPullDistance(50); // Hold at indicator position
            haptics.tap();

            try {
                await onRefresh();
            } finally {
                setIsRefreshing(false);
                setPullDistance(0);
            }
        } else {
            setPullDistance(0);
        }
    }, [pullDistance, isRefreshing, onRefresh]);

    return (
        <div
            ref={containerRef}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="relative"
        >
            {/* Pull Indicator Banner */}
            <div
                style={{
                    height: `${pullDistance}px`,
                    opacity: pullDistance > 10 ? 1 : 0
                }}
                className="overflow-hidden transition-[height,opacity] duration-150 flex items-center justify-center text-cyan-400 pointer-events-none"
            >
                <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-950/70 border border-cyan-400/30 text-[10px] font-black uppercase tracking-widest text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.3)]">
                    {isRefreshing ? (
                        <>
                            <Loader2 size={13} className="animate-spin text-cyan-400" />
                            <span>Aggiornamento...</span>
                        </>
                    ) : pullDistance >= PULL_THRESHOLD ? (
                        <>
                            <ArrowDown size={13} className="rotate-180 transition-transform text-yellow-400" />
                            <span className="text-yellow-300">Rilascia per aggiornare</span>
                        </>
                    ) : (
                        <>
                            <ArrowDown size={13} className="animate-bounce" />
                            <span>Trascina per aggiornare</span>
                        </>
                    )}
                </div>
            </div>

            {/* Content */}
            <div
                style={
                    pullDistance > 0
                        ? {
                              transform: `translateY(${pullDistance * 0.25}px)`,
                              transition: isPullingRef.current ? 'none' : 'transform 0.2s ease-out'
                          }
                        : undefined
                }
            >
                {children}
            </div>
        </div>
    );
};
