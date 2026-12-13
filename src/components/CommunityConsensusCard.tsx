import React, { useState, useEffect } from 'react';
import { Sparkles, Ticket, Copy, Share2, X, ChevronRight, Lock } from 'lucide-react';
import type { Matchday } from '../types';
import { consensusSlipService, type ConsensusSlipData } from '../services/consensusSlipService';
import { getSerieARoundNumber } from '../data/serieA2026_2027';
import { toast } from 'sonner';
import { haptics } from '../utils/haptics';

interface CommunityConsensusCardProps {
    matchday: Matchday | null;
}

const MIN_SLIPS_REQUIRED = 2;

export const CommunityConsensusCard: React.FC<CommunityConsensusCardProps> = ({ matchday }) => {
    const [data, setData] = useState<ConsensusSlipData | null>(null);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);

    useEffect(() => {
        let active = true;
        if (!matchday) {
            setData(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        consensusSlipService
            .getConsensusSlip(matchday)
            .then(res => {
                if (active) setData(res);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [matchday?.id, matchday?.matches?.length]);

    if (!matchday || loading) return null;

    const totalSlips = data?.totalSlips ?? 0;
    const isReady = Boolean(data && totalSlips >= MIN_SLIPS_REQUIRED);
    const serieARound = data?.serieARound ?? getSerieARoundNumber(matchday.matches);
    const roundLabel = serieARound ? `${serieARound}ª Giornata Serie A` : 'Giornata in corso';

    const handleCopy = async () => {
        if (!data) return;
        haptics.tap();
        const text = consensusSlipService.formatSlipForCopy(data);
        try {
            await navigator.clipboard.writeText(text);
            toast.success('Bolletta copiata negli appunti! 📋🎲');
        } catch {
            toast.error('Impossibile copiare automaticamente.');
        }
    };

    const handleShare = async () => {
        if (!data) return;
        haptics.tap();
        const text = consensusSlipService.formatSlipForCopy(data);
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: `🎲 Bolletta Comitiva - ${roundLabel}`,
                    text
                });
                return;
            } catch (err: unknown) {
                if ((err as { name?: string })?.name === 'AbortError') return;
            }
        }
        await handleCopy();
    };

    return (
        <>
            {/* Ultra-Compact Home Card */}
            <button
                type="button"
                disabled={!isReady}
                onClick={() => {
                    if (!isReady) return;
                    haptics.tap();
                    setIsModalOpen(true);
                }}
                className={`w-full text-left relative overflow-hidden rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-[#071318]/90 via-[#070b14]/95 to-[#09121a]/90 px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_12px_35px_rgba(0,0,0,0.65)] transition-all duration-300 group ${
                    isReady
                        ? 'hover:border-emerald-400/50 hover:shadow-[0_0_25px_rgba(16,185,129,0.2)] active:scale-[0.99] cursor-pointer'
                        : 'opacity-80 cursor-default'
                }`}
            >
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-cyan-400/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-400/10 border border-emerald-400/35 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(16,185,129,0.2)] group-hover:scale-105 transition-transform">
                            <Ticket size={18} className="text-emerald-300" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs sm:text-sm font-black italic uppercase tracking-tight text-white flex items-center gap-1.5 truncate">
                                    <Sparkles size={12} className="text-emerald-300 shrink-0" />
                                    Visualizza Bolletta Comitiva
                                </span>
                                <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-gray-400 shrink-0">
                                    Solo Extra App
                                </span>
                            </div>
                            <p className="text-[10px] sm:text-[11px] font-mono text-gray-300 mt-0.5 truncate">
                                {isReady
                                    ? roundLabel
                                    : `${roundLabel} · In attesa (${totalSlips}/${MIN_SLIPS_REQUIRED})`}
                            </p>
                        </div>
                    </div>

                    {isReady ? (
                        <div className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-[9px] sm:text-[10px] font-black uppercase tracking-wider shadow-[0_0_15px_rgba(16,185,129,0.3)] group-hover:brightness-110 transition-all">
                            <span className="hidden xs:inline">Apri</span>
                            <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                        </div>
                    ) : (
                        <div className="shrink-0 p-2 rounded-xl bg-black/40 border border-white/10 text-emerald-400/60">
                            <Lock size={14} />
                        </div>
                    )}
                </div>
            </button>

            {/* Full Ticket Modal */}
            {isModalOpen && data && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4">
                    <div
                        className="absolute inset-0 bg-black/90 backdrop-blur-sm"
                        onClick={() => setIsModalOpen(false)}
                    />
                    <div className="relative z-10 w-full max-w-2xl bg-[#070b12] border border-emerald-400/35 rounded-3xl shadow-[0_0_60px_rgba(16,185,129,0.2)] max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="p-5 sm:p-6 border-b border-white/10 flex items-start justify-between gap-3 bg-gradient-to-r from-emerald-500/10 via-transparent to-cyan-500/10">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Ticket size={16} className="text-emerald-300" />
                                    <span className="text-[10px] font-mono font-black uppercase tracking-[0.25em] text-emerald-300">
                                        {roundLabel} · {data.totalSlips} Schedine
                                    </span>
                                </div>
                                <h3 className="text-xl sm:text-2xl font-black italic uppercase text-white tracking-tight mt-1">
                                    Bolletta della Comitiva
                                </h3>
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                    Consiglio statistico basato sulla media anonima della Lega, pensato solo per giocate esterne.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 hover:text-white transition-colors cursor-pointer"
                                aria-label="Chiudi"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Match List */}
                        <div className="overflow-y-auto p-4 sm:p-6 space-y-2.5 custom-scrollbar">
                            {data.matches.map(m => (
                                <div
                                    key={m.index}
                                    className="p-3 sm:p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-mono font-black text-gray-500">
                                                #{m.index + 1}
                                            </span>
                                            <span className="text-xs sm:text-sm font-black uppercase text-white truncate">
                                                {m.home} <span className="text-gray-500 font-normal">vs</span> {m.away}
                                            </span>
                                        </div>
                                        {/* Distribution Bar */}
                                        <div className="mt-2 flex items-center gap-2 text-[9px] font-mono text-gray-400">
                                            <span>1: {m.percentages['1']}%</span>
                                            <span className="text-gray-600">·</span>
                                            <span>X: {m.percentages['X']}%</span>
                                            <span className="text-gray-600">·</span>
                                            <span>2: {m.percentages['2']}%</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                                        <span
                                            className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                                m.tier === 'LOCK'
                                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                                                    : m.tier === 'LEAN'
                                                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40'
                                                    : 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                                            }`}
                                        >
                                            {m.tier === 'LOCK'
                                                ? `Fissa ${m.confidence}%`
                                                : m.tier === 'LEAN'
                                                ? `Favorita ${m.confidence}%`
                                                : `Equilibrio · ${m.doubleChance}`}
                                        </span>
                                        <div
                                            className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center border ${
                                                m.tier === 'LOCK'
                                                    ? 'bg-emerald-400 text-black border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                                                    : m.tier === 'LEAN'
                                                    ? 'bg-cyan-400 text-black border-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.35)]'
                                                    : 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                                            }`}
                                        >
                                            {m.tier === 'SPLIT' ? m.doubleChance : m.recommendedSign}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Footer */}
                        <div className="p-4 sm:p-5 border-t border-white/10 bg-black/40 flex flex-col sm:flex-row items-center justify-between gap-3">
                            <span className="text-[10px] font-mono text-gray-500 text-center sm:text-left">
                                Dati aggregati anonimamente · Non influisce su nessuna classifica
                            </span>
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <Copy size={14} />
                                    Copia
                                </button>
                                <button
                                    type="button"
                                    onClick={handleShare}
                                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(16,185,129,0.3)] cursor-pointer"
                                >
                                    <Share2 size={14} />
                                    Condividi
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
