import React, { useState, useEffect } from 'react';
import { gameService } from '../services/gameService';
import type { Matchday } from '../types';
import { SurvivalAdminPanel } from './SurvivalAdminPanel';
import { UserManagementPanel } from './UserManagementPanel';
import { FBLegaAdminPanel } from './FBLegaAdminPanel';
import { Star, Calendar, Sparkles, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { SERIE_A_SCHEDULE_2026_2027 } from '../data/serieA2026_2027';
import { communityFeedService } from '../services/communityFeedService';
import { fannyBotService } from '../services/fannyBotService';
import { adminShareService } from '../services/adminShareService';
import { haptics } from '../utils/haptics';
import type { CommunityPostType } from '../types';

interface AdminDashboardProps {
    onToggleView?: () => void;
    initialTab?: 'MATCHDAY' | 'SURVIVAL' | 'USERS' | 'LEGA' | 'BOT';
}

const getArchivedRoundNumbers = (archivedMatchdays: Matchday[]): number[] => {
    const archivedRounds = new Set<number>();

    for (const amd of archivedMatchdays) {
        if (!amd.matches || amd.matches.length < 5) continue;

        for (const [roundStr, schedMatches] of Object.entries(SERIE_A_SCHEDULE_2026_2027)) {
            const roundNum = parseInt(roundStr);
            const matchCount = amd.matches.filter(m =>
                schedMatches.some(sm =>
                    sm.home.trim().toUpperCase() === m.home?.trim()?.toUpperCase() &&
                    sm.away.trim().toUpperCase() === m.away?.trim()?.toUpperCase()
                )
            ).length;

            if (matchCount >= 5) {
                archivedRounds.add(roundNum);
            }
        }
    }

    return Array.from(archivedRounds).sort((a, b) => a - b);
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onToggleView, initialTab = 'MATCHDAY' }) => {
    const [activeTab, setActiveTab] = useState<'MATCHDAY' | 'SURVIVAL' | 'USERS' | 'SYSTEM' | 'LEGA' | 'BOT'>(initialTab);
    const [matchday, setMatchday] = useState<Matchday | null>(null);
    const [loading, setLoading] = useState(false);
    const [selectedRound, setSelectedRound] = useState<number>(1);
    const [archivedRounds, setArchivedRounds] = useState<number[]>([]);

    // Bot broadcast state
    const [botTitle, setBotTitle] = useState('');
    const [botContent, setBotContent] = useState('');
    const [botType, setBotType] = useState<CommunityPostType>('BOT_ALERT');
    const [isPostingBot, setIsPostingBot] = useState(false);

    const loadArchivedRounds = React.useCallback(async () => {
        try {
            const archivedMds = await gameService.getArchivedMatchdays();
            const rounds = getArchivedRoundNumbers(archivedMds);
            setArchivedRounds(rounds);
        } catch (e) {
            console.error('Error loading archived rounds:', e);
        }
    }, []);

    useEffect(() => {
        gameService.getMatchday().then(setMatchday);
        loadArchivedRounds();
    }, [loadArchivedRounds]);

    // Available rounds exclude already archived and processed ones
    const availableRounds = React.useMemo(() => {
        return Array.from({ length: 38 }, (_, i) => i + 1).filter(
            (g) => !archivedRounds.includes(g)
        );
    }, [archivedRounds]);

    // Ensure selectedRound is always in availableRounds
    useEffect(() => {
        if (availableRounds.length > 0 && !availableRounds.includes(selectedRound)) {
            setSelectedRound(availableRounds[0]);
        }
    }, [availableRounds, selectedRound]);

    // Detect currently loaded round for active matchday
    const currentActiveRound = React.useMemo(() => {
        if (!matchday || !matchday.matches || matchday.matches.length < 5) return null;
        for (const [roundStr, schedMatches] of Object.entries(SERIE_A_SCHEDULE_2026_2027)) {
            const r = parseInt(roundStr);
            const matchCount = matchday.matches.filter(m =>
                schedMatches.some(sm =>
                    sm.home.trim().toUpperCase() === m.home?.trim()?.toUpperCase() &&
                    sm.away.trim().toUpperCase() === m.away?.trim()?.toUpperCase()
                )
            ).length;
            if (matchCount >= 5) return r;
        }
        return null;
    }, [matchday]);

    // Helper to format date for datetime-local input (handling local timezone)
    const formatForInput = (isoString: string) => {
        try {
            const date = new Date(isoString);
            if (isNaN(date.getTime())) return "";
            const tzOffset = date.getTimezoneOffset() * 60000;
            const localISODate = new Date(date.getTime() - tzOffset).toISOString();
            return localISODate.slice(0, 16);
        } catch {
            return isoString.slice(0, 16);
        }
    };

    // Handlers
    const handleUpdateMatch = (idx: number, field: 'home' | 'away', val: string) => {
        if (!matchday) return;
        const newMatches = [...matchday.matches];
        newMatches[idx] = { ...newMatches[idx], [field]: val.toUpperCase() };
        setMatchday({ ...matchday, matches: newMatches });
        gameService.updateMatch(idx, newMatches[idx]);
    };


    if (!matchday) {
        return (
            <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#dfff00] p-6 text-black z-[1000]">
                <h1 className="text-4xl md:text-6xl font-black italic tracking-tighter mb-6 text-center">ADMIN CONSOLE</h1>
                <div className="bg-black text-[#dfff00] p-8 md:p-10 rounded-[40px] shadow-[20px_20px_0px_rgba(0,0,0,0.2)] text-center max-w-md w-full border-4 border-black space-y-6">
                    <div>
                        <p className="font-bold uppercase tracking-widest text-xs opacity-70 mb-2">Nessuna giornata attiva nel sistema</p>
                        <h2 className="text-xl font-black italic text-white uppercase">Seleziona Giornata Serie A</h2>
                        {archivedRounds.length > 0 && (
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">
                                {archivedRounds.length} {archivedRounds.length === 1 ? 'giornata archiviata' : 'giornate archiviate'}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-3 bg-white/10 p-2 rounded-2xl border border-white/20">
                        <Calendar size={20} className="text-[#dfff00] ml-2" />
                        <select
                            value={selectedRound}
                            onChange={(e) => setSelectedRound(parseInt(e.target.value))}
                            className="bg-transparent text-white font-black text-lg uppercase outline-none w-full cursor-pointer"
                            disabled={availableRounds.length === 0}
                        >
                            {availableRounds.length === 0 ? (
                                <option value="" className="bg-black text-white">
                                    Tutte le giornate archiviate
                                </option>
                            ) : (
                                availableRounds.map((g) => (
                                    <option key={g} value={g} className="bg-black text-white">
                                        Giornata {g} (Serie A 2026/27)
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                    <button
                        onClick={async () => {
                            haptics.tap();
                            if (!window.confirm(`Aprire e pre-compilare la GIORNATA ${selectedRound} con le 10 partite di Serie A?`)) return;
                            setLoading(true);
                            const res = await gameService.createMatchday();
                            if (res.success) {
                                const roundMatches = SERIE_A_SCHEDULE_2026_2027[selectedRound];
                                if (roundMatches) {
                                    await gameService.updateAllMatches(roundMatches as any);
                                }
                                const md = await gameService.getMatchday();
                                setMatchday(md);
                                await loadArchivedRounds();
                                haptics.success();
                                toast.success(`Giornata ${selectedRound} creata con le 10 partite ufficiali!`);
                            } else {
                                haptics.warning();
                                alert("Errore inizializzazione: " + res.message);
                            }
                            setLoading(false);
                        }}
                        disabled={loading || availableRounds.length === 0}
                        className="w-full bg-[#dfff00] text-black py-4 rounded-2xl font-black text-lg hover:scale-105 active:scale-95 transition-all shadow-[8px_8px_0px_black] border-2 border-black disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'CARICAMENTO...' : availableRounds.length === 0 ? 'TUTTE ARCHIVIATE' : `⚡ APRI GIORNATA ${selectedRound}`}
                    </button>
                    {onToggleView && (
                        <button onClick={onToggleView} className="mt-4 text-xs font-black uppercase tracking-widest border-b border-[#dfff00]/30 pb-1 text-[#dfff00]">
                            ← BACK TO HOME
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] -mx-4 -mt-4 md:-mx-8 md:-mt-8 p-4 md:p-10 pt-16 md:pt-20 animate-fade-in text-white relative">
            <div className="max-w-6xl mx-auto space-y-8 pb-20">
                {/* Header Section */}
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 border-b border-white/10 pb-6">
                    <div className="flex flex-col lg:flex-row items-center gap-6 w-full lg:w-auto">
                        <h2 className="text-3xl md:text-5xl font-black italic tracking-tighter text-white shrink-0 uppercase">Admin</h2>

                        {/* Tab Switcher - Optimized for Mobile (Scrollable & Thinner) */}
                        <div className="flex gap-1 bg-white/5 p-1 rounded-xl border border-white/10 w-full lg:w-auto overflow-x-auto no-scrollbar scroll-smooth">
                            {[
                                { id: 'MATCHDAY', label: 'Giornate', icon: '📅' },
                                { id: 'LEGA', label: 'Fanta 1X2', icon: '🏆' },
                                { id: 'BOT', label: 'FannyBot', icon: '🤖' },
                                { id: 'SURVIVAL', label: 'Survival', icon: '☠️' },
                                { id: 'USERS', label: 'Utenti', icon: '👥' },
                                { id: 'SYSTEM', label: 'System', icon: '⚙️' }
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id as 'MATCHDAY' | 'SURVIVAL' | 'USERS' | 'SYSTEM' | 'LEGA' | 'BOT')}
                                    className={`flex-1 md:flex-none whitespace-nowrap px-3 md:px-5 py-2 rounded-lg text-[9px] md:text-[10px] font-black uppercase tracking-wider transition-all
                                        ${activeTab === tab.id
                                            ? tab.id === 'SYSTEM' ? 'bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.3)]' : tab.id === 'BOT' ? 'bg-cyan-400 text-black shadow-[0_0_15px_rgba(6,182,212,0.4)]' : 'bg-[#dfff00] text-black shadow-[0_0_15px_rgba(223,255,0,0.3)]'
                                            : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                                >
                                    <span className="mr-1.5">{tab.icon}</span> {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    {onToggleView && (
                        <button onClick={onToggleView} className="w-full md:w-auto bg-transparent text-[#dfff00] px-6 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest hover:bg-[#dfff00]/10 hover:scale-[1.02] active:scale-95 transition-all border border-[#dfff00]/50 shadow-[0_0_15px_rgba(223,255,0,0.1)]">
                            ← HOME
                        </button>
                    )}
                </div>

                {activeTab === 'MATCHDAY' ? (
                    <div className="space-y-6 animate-fade-in">
                        {/* Global Config Cards */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            <div className="bg-transparent text-white p-5 md:p-8 rounded-[24px] border-2 border-[#dfff00] shadow-[0_0_20px_rgba(223,255,0,0.1)] space-y-4 relative overflow-hidden group">
                                <div className="absolute inset-0 bg-[#dfff00]/5 -z-10 group-hover:bg-[#dfff00]/10 transition-colors duration-500"></div>
                            <div className="space-y-1">
                                    <label className="text-[9px] font-black uppercase tracking-widest text-[#dfff00]/80">⏰ Deadline Giornata (Ora Locale)</label>
                                    <div className="relative">
                                        <input
                                            type="datetime-local"
                                            value={formatForInput(matchday.deadline)}
                                            onChange={async (e) => {
                                                const val = e.target.value;
                                                const localDate = new Date(val);
                                                const isoDate = localDate.toISOString();
                                                setMatchday({ ...matchday, deadline: isoDate });
                                                await gameService.updateDeadline(isoDate);
                                                const md = await gameService.getMatchday();
                                                setMatchday(md);
                                            }}
                                            className="bg-black/50 border border-white/10 rounded-xl px-5 py-3 w-full text-white font-black text-lg outline-none focus:border-[#dfff00] focus:shadow-[0_0_15px_rgba(223,255,0,0.2)] transition-all cursor-pointer"
                                        />
                                        <div className="absolute top-1/2 right-6 -translate-y-1/2 pointer-events-none text-2xl opacity-50">📅</div>
                                    </div>
                                    <p className="text-[9px] font-bold opacity-30 uppercase tracking-widest text-white">Sincronizzazione orario attiva</p>

                                    <div className="mt-3 flex items-center gap-3">
                                        {matchday.betsLocked ? (
                                            <>
                                                <span className="px-3 py-1 rounded-full bg-red-600 text-black font-black text-[10px] uppercase">Scommesse CHIUSE</span>
                                                <button
                                                    onClick={async () => {
                                                        if (!confirm('Sbloccare le scommesse per questa giornata?')) return;
                                                        const res = await gameService.setBetLock(false);
                                                        if (res && res.success) {
                                                            const md = await gameService.getMatchday();
                                                            setMatchday(md);
                                                            alert('Scommesse sbloccate.');
                                                        } else {
                                                            alert('Errore: ' + (res?.message || 'Operazione fallita'));
                                                        }
                                                    }}
                                                    className="px-3 py-2 rounded-xl bg-amber-600 text-black font-black uppercase text-xs tracking-widest hover:bg-amber-500 transition-all"
                                                >
                                                    Sblocca Inserimenti
                                                </button>
                                            </>
                                        ) : (
                                            <span className="px-3 py-1 rounded-full bg-green-600 text-black font-black text-[10px] uppercase">Scommesse APERTE</span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="bg-transparent p-5 md:p-8 rounded-[24px] border-2 border-white/20 hover:border-white/40 transition-colors shadow-2xl flex flex-col justify-center items-center text-center relative overflow-hidden">
                                <h3 className="text-white text-2xl font-black italic uppercase tracking-tighter mb-5">Azioni Rapide</h3>
                                <div className="flex flex-col sm:flex-row gap-4 w-full">
                                    <button
                                        onClick={async () => {
                                            if (confirm("Reset completo giornata?")) {
                                                await gameService.resetMatchday();
                                                const md = await gameService.getMatchday();
                                                setMatchday(md);
                                                await loadArchivedRounds();
                                            }
                                        }}
                                        className="flex-1 bg-transparent text-red-500 py-4 rounded-2xl font-black text-xs uppercase tracking-widest border border-red-500/50 hover:bg-red-500 hover:text-white hover:border-red-500 hover:shadow-[0_0_20px_rgba(239,68,68,0.4)] transition-all"
                                    >
                                        ⚠ Reset
                                    </button>
                                    <button
                                        onClick={async () => {
                                            if (confirm("Archiviare giornata? Questo PROCESSERÀ AUTOMATICAMENTE anche il round Survival!")) {
                                                const res = await gameService.archiveMatchday(matchday.id);
                                                let msg = res.message;
                                                if (res.survivalStats) {
                                                    msg += `\n\n💀 SURVIVAL:\n- Eliminati: ${res.survivalStats.eliminated}\n- Avanzati: ${res.survivalStats.advanced}`;
                                                }
                                                alert(msg);
                                                const md = await gameService.getMatchday();
                                                setMatchday(md);
                                                await loadArchivedRounds();
                                            }
                                        }}
                                        className="flex-1 bg-transparent text-[#dfff00] py-4 rounded-2xl font-black text-xs uppercase tracking-widest border border-[#dfff00]/50 hover:bg-[#dfff00] hover:text-black hover:border-[#dfff00] hover:shadow-[0_0_20px_rgba(223,255,0,0.4)] transition-all"
                                    >
                                        📂 Archivia & Processa
                                    </button>
                                </div>

                                <button
                                    onClick={async () => {
                                        const res = await adminShareService.shareBestSlip(matchday?.id);
                                        if (res.success) {
                                            if (res.method === 'native') {
                                                toast.success('Schedina MVP condivisa con successo! 📲👑');
                                            } else {
                                                toast.success('Schedina MVP copiata negli appunti! Incollala su WhatsApp o Telegram 📋🔥');
                                            }
                                        } else {
                                            toast.error(res.error || 'Nessun pronostico registrato per questa giornata.');
                                        }
                                    }}
                                    className="w-full mt-3 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 border border-emerald-500/40 text-emerald-300 hover:text-white hover:bg-emerald-500/30 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-[0_0_15px_rgba(16,185,129,0.15)] active:scale-95 cursor-pointer"
                                >
                                    <Share2 size={16} />
                                    📲 Condividi MVP Giornata sul Gruppo
                                </button>
                            </div>
                        </div>

                        <div className="bg-transparent rounded-[24px] p-5 md:p-8 border-2 border-white/10 relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#dfff00] to-transparent opacity-50"></div>
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                                <div>
                                    <h3 className="text-2xl font-black italic uppercase tracking-tighter text-white flex items-center gap-3">
                                        Match Editor (10 Match Serie A) 
                                        <span className="text-[10px] font-bold bg-[#dfff00] text-black px-2 py-0.5 rounded-full not-italic tracking-normal">Active</span>
                                        {currentActiveRound && (
                                            <span className="text-xs font-mono font-bold text-[#dfff00] bg-[#dfff00]/10 border border-[#dfff00]/30 px-2.5 py-0.5 rounded-lg">
                                                Giornata {currentActiveRound}
                                            </span>
                                        )}
                                    </h3>
                                    {archivedRounds.length > 0 && (
                                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-1">
                                            {archivedRounds.length} {archivedRounds.length === 1 ? 'giornata archiviata' : 'giornate archiviate'}
                                        </p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 bg-black/60 px-3 py-1.5 rounded-xl border border-white/10">
                                        <Calendar size={16} className="text-[#dfff00]" />
                                        <select
                                            value={selectedRound}
                                            onChange={(e) => setSelectedRound(parseInt(e.target.value))}
                                            className="bg-transparent text-white font-black text-xs uppercase outline-none cursor-pointer"
                                            disabled={availableRounds.length === 0}
                                        >
                                            {availableRounds.length === 0 ? (
                                                <option value="" className="bg-black text-white">
                                                    Nessuna giornata disponibile
                                                </option>
                                            ) : (
                                                availableRounds.map((g) => (
                                                    <option key={g} value={g} className="bg-black text-white">
                                                        Giornata {g}
                                                    </option>
                                                ))
                                            )}
                                        </select>
                                    </div>
                                    <button
                                        onClick={async () => {
                                            haptics.tap();
                                            const roundMatches = SERIE_A_SCHEDULE_2026_2027[selectedRound];
                                            if (!roundMatches) {
                                                haptics.warning();
                                                toast.error('Nessun match trovato per la giornata selezionata');
                                                return;
                                            }
                                            if (!confirm(`Caricare le 10 partite ufficiali della GIORNATA ${selectedRound} Serie A?`)) return;

                                            setLoading(true);
                                            const res = await gameService.updateAllMatches(roundMatches as any);
                                            if (res.success) {
                                                const md = await gameService.getMatchday();
                                                setMatchday(md);
                                                await loadArchivedRounds();
                                                haptics.success();
                                                toast.success(`✅ Caricate le 10 partite della Giornata ${selectedRound}!`);
                                            } else {
                                                haptics.warning();
                                                toast.error(res.message);
                                            }
                                            setLoading(false);
                                        }}
                                        disabled={loading || availableRounds.length === 0}
                                        className="px-4 py-2 bg-[#dfff00] text-black rounded-xl font-black text-[10px] uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-[0_0_15px_rgba(223,255,0,0.2)] disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        ⚡ Carica Giornata {selectedRound}
                                    </button>
                                </div>
                            </div>
                            <div className="grid gap-2.5">
                                {matchday.matches.map((m, idx) => (
                                    <div key={idx} className={`bg-white/5 p-2.5 md:px-4 md:py-2.5 rounded-xl border transition-all flex flex-col lg:flex-row items-center gap-2.5 group ${matchday.jollyMatchIndex === idx ? 'border-[#5d8aa8] bg-[#5d8aa8]/5' : 'border-white/5 hover:border-[#dfff00]/30'}`}>
                                        <div className="flex items-center justify-between lg:justify-start gap-2 w-full lg:w-auto shrink-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className={`text-base md:text-lg font-black italic font-mono transition-all min-w-[26px] ${matchday.jollyMatchIndex === idx ? 'text-[#dfff00]' : 'text-white/25'}`}>
                                                    #{idx + 1}
                                                </span>
                                                {idx < 10 && (
                                                    <button
                                                        onClick={async () => {
                                                            haptics.tap();
                                                            const res = await gameService.updateJollyMatch(matchday.id, idx);
                                                            if (res.success) {
                                                                setMatchday({ ...matchday, jollyMatchIndex: idx });
                                                                haptics.success();
                                                                toast.success(`Match #${idx + 1} impostato come JOLLY ⭐`, {
                                                                    description: "Il calcolo dei punti speciali verrà applicato in FB Lega."
                                                                });
                                                            }
                                                        }}
                                                        className={`p-1 rounded-md border transition-all ${matchday.jollyMatchIndex === idx
                                                            ? 'bg-[#5d8aa8] border-[#5d8aa8] text-white shadow-[0_0_10px_rgba(93,138,168,0.5)]'
                                                            : 'bg-white/5 border-white/10 text-gray-500 hover:border-[#5d8aa8] hover:text-[#5d8aa8]'
                                                            }`}
                                                        title="Imposta come Match Jolly (Solo Lega)"
                                                    >
                                                        <Star size={12} fill={matchday.jollyMatchIndex === idx ? "currentColor" : "none"} />
                                                    </button>
                                                )}
                                            </div>
                                            <div className="lg:hidden bg-black/40 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase text-gray-400 border border-white/5">
                                                {m.league}
                                            </div>
                                        </div>

                                        <div className="flex-1 w-full grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 md:gap-2">
                                            <input
                                                type="text"
                                                value={m.home}
                                                onPointerDown={() => haptics.tap()}
                                                onChange={(e) => handleUpdateMatch(idx, 'home', e.target.value)}
                                                className="min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-black text-xs sm:text-sm text-center md:text-left focus:border-[#dfff00] outline-none transition-colors"
                                            />
                                            <span className="text-[#dfff00] font-black italic text-[9px] opacity-40 text-center uppercase">VS</span>
                                            <input
                                                type="text"
                                                value={m.away}
                                                onPointerDown={() => haptics.tap()}
                                                onChange={(e) => handleUpdateMatch(idx, 'away', e.target.value)}
                                                className="min-w-0 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-black text-xs sm:text-sm text-center md:text-right focus:border-[#dfff00] outline-none transition-colors"
                                            />
                                        </div>

                                        <div className="hidden lg:block bg-black/40 px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest text-gray-400 border border-white/5 min-w-[75px] text-center">
                                            {m.league}
                                        </div>

                                        {/* Result Buttons */}
                                        <div className="flex gap-1.5 bg-black/40 p-1 rounded-xl border border-white/10 w-full lg:w-auto shrink-0">
                                            {['1', 'X', '2'].map(res => (
                                                <button
                                                    key={res}
                                                    onClick={() => {
                                                        haptics.tap();
                                                        gameService.updateMatchResult(idx, res);
                                                        const newResults = [...matchday.results];
                                                        newResults[idx] = res;
                                                        setMatchday({ ...matchday, results: newResults });
                                                    }}
                                                    className={`h-9 w-full lg:w-9 rounded-lg font-black text-sm transition-all ${matchday.results[idx] === res
                                                        ? 'bg-[#dfff00] text-black shadow-[0_0_10px_rgba(223,255,0,0.4)] scale-105'
                                                        : 'text-gray-500 hover:text-white hover:bg-white/10'
                                                        }`}
                                                >
                                                    {res}
                                                </button>
                                            ))}
                                            <button
                                                onClick={() => {
                                                    haptics.tap();
                                                    gameService.updateMatchResult(idx, null);
                                                    const newResults = [...matchday.results];
                                                    newResults[idx] = null;
                                                    setMatchday({ ...matchday, results: newResults });
                                                }}
                                                className="h-9 w-10 lg:w-9 shrink-0 rounded-lg bg-transparent border border-white/5 flex items-center justify-center text-sm text-gray-600 hover:text-red-500 hover:border-red-500/50 transition-all"
                                            >
                                                ↺
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : activeTab === 'USERS' ? (
                    <div className="bg-transparent rounded-[30px] p-4 md:p-10 border-2 border-white/10 relative overflow-hidden">
                        <UserManagementPanel />
                    </div>
                ) : activeTab === 'SYSTEM' ? (
                    <div className="space-y-8 animate-fade-in">
                        <div className="bg-transparent rounded-[30px] p-10 border-2 border-red-500/20 relative overflow-hidden text-center">
                            <div className="max-w-xl mx-auto space-y-8">
                                <div className="space-y-4">
                                    <h3 className="text-4xl font-black italic text-red-500 uppercase tracking-tighter">RESET TOTALE SISTEMA</h3>
                                    <p className="text-gray-400 font-bold uppercase tracking-widest leading-relaxed">
                                        Questa azione <span className="text-red-500">eliminerà permanentemente</span> tutte le scommesse, i duelli, le stagioni survival e le giornate create.
                                        Inoltre, resetterà i token e le statistiche di <span className="text-white">tutti gli utenti</span> ai valori predefiniti per il lancio ufficiale.
                                    </p>
                                </div>

                                <div className="bg-red-500/5 p-6 rounded-3xl border border-red-500/10">
                                    <p className="text-[10px] font-black text-red-500 uppercase tracking-[0.3em] mb-4">⚠ ATTENZIONE: AZIONE IRREVERSIBILE ⚠</p>
                                    <button
                                        onClick={async () => {
                                            const secret = prompt("Per confermare il reset totale, scrivi 'RESET' (senza virgolette):");
                                            if (secret !== 'RESET') return;

                                            setLoading(true);
                                            const res = await gameService.resetSystem();
                                            setLoading(false);

                                            if (res.success) {
                                                alert(res.message);
                                                window.location.reload();
                                            } else {
                                                alert("Errore durante il reset: " + res.message);
                                            }
                                        }}
                                        disabled={loading}
                                        className="w-full bg-red-600 text-white py-5 rounded-2xl font-black text-xl hover:bg-red-500 hover:scale-105 active:scale-95 transition-all shadow-[0_0_30px_rgba(239,68,68,0.3)] border border-red-400/30"
                                    >
                                        {loading ? 'RESETTING...' : 'ESIGUI RESET DI LANCIO'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : activeTab === 'BOT' ? (
                    <div className="bg-transparent rounded-[30px] p-6 md:p-10 border-2 border-cyan-400/30 relative overflow-hidden space-y-6">
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-cyan-300">Curva Control Room</span>
                            <h3 className="text-3xl font-black italic text-white uppercase tracking-tighter mt-1">Fai Parlare il FannyBot</h3>
                            <p className="text-gray-400 text-xs">Invia un bollettino, uno sfottò o un annuncio ufficiale direttamente nella Curva a nome del Bot.</p>
                        </div>

                        {/* Smart Autonomous Generator Banner */}
                        <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-950/60 via-purple-950/40 to-black/60 border border-cyan-400/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_0_20px_rgba(6,182,212,0.15)]">
                            <div>
                                <h4 className="text-sm font-black italic uppercase text-cyan-300 flex items-center gap-2">
                                    <Sparkles size={16} className="text-yellow-400 animate-pulse" />
                                    Ispirazione FannyBot (Generatore Rapido)
                                </h4>
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                    Lascia che il Bot scelga da solo l'argomento migliore in base ai dati della settimana!
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={async () => {
                                    const smart = await fannyBotService.generateSmartBulletin();
                                    setBotTitle(smart.title);
                                    setBotContent(smart.content);
                                    setBotType(smart.type);
                                    toast.success('Bozza generata dal FannyBot! Puoi modificarla o lanciarla.');
                                }}
                                className="px-4 py-2 bg-gradient-to-r from-cyan-400 to-yellow-400 text-black font-black uppercase text-[10px] tracking-widest rounded-xl hover:scale-105 active:scale-95 transition-all shadow-[0_0_15px_rgba(6,182,212,0.4)] shrink-0"
                            >
                                ⚡ Genera Bollettino
                            </button>
                        </div>

                        {/* Quick Presets */}
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-gray-400 block mb-2">Preset Rapidi:</span>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const res = await adminShareService.shareBestSlip(matchday?.id);
                                        if (res.success) {
                                            if (res.method === 'native') {
                                                toast.success('Schedina MVP condivisa! 📲👑');
                                            } else {
                                                toast.success('Schedina MVP copiata negli appunti! Incollala su WhatsApp o Telegram 📋🔥');
                                            }
                                        } else {
                                            toast.error(res.error || 'Nessun pronostico trovato per la giornata.');
                                        }
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30 transition flex items-center gap-1 cursor-pointer"
                                >
                                    📲 Condividi MVP su WhatsApp/TG
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (matchday?.deadline) {
                                            const diffMs = new Date(matchday.deadline).getTime() - Date.now();
                                            const totalHours = Math.floor(diffMs / 3600000);
                                            const totalMinutes = Math.floor((diffMs % 3600000) / 60000);
                                            const timeString = diffMs > 0 
                                                ? (totalHours > 24 ? `circa ${Math.floor(totalHours/24)} giorni` : `${totalHours}h e ${totalMinutes}m`)
                                                : 'pochissimo tempo';
                                            setBotTitle(`⏰ ATTENZIONE FANNIES: SCADENZA ROUND ${matchday.id}`);
                                            setBotContent(`Attenzione Fannies: mancano ${timeString} al fischio d'inizio! Chi non consegna la schedina si candida ufficialmente al Cucchiaio di Legno. Correte a salvare i pronostici! ⏳⚽`);
                                        } else {
                                            setBotTitle('⏰ SCADENZA SCHEDINE VICINA!');
                                            setBotContent('Attenzione Fannies: mancano poche ore al fischio d\'inizio! Chi non consegna la schedina si becca il Cucchiaio di Legno d\'ufficio. Correte a piazzare i pronostici! ⏳');
                                        }
                                        setBotType('BOT_DEADLINE');
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-300 hover:text-cyan-300 hover:bg-white/10 transition"
                                >
                                    ⏳ Scadenza Schedine
                                </button>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        toast.loading('Invio allerta scadenza in corso...');
                                        const res = await fannyBotService.postDeadlineAlert();
                                        toast.dismiss();
                                        if (res.success) {
                                            toast.success('Allerta scadenza pubblicata in Curva e notificata agli utenti! 🤖⏰');
                                        } else {
                                            toast.error(res.error || 'Errore durante l\'invio');
                                        }
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/30 text-xs font-bold text-red-300 hover:bg-red-500/30 transition flex items-center gap-1"
                                >
                                    🚨 Allerta Subito in Curva
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBotTitle('🚨 SORPASSO IN VETTA ALLA LEGA!');
                                        setBotContent('Clamoroso ribaltone in classifica: il capolista perde la vetta! La tensione è alle stelle, chi resisterà fino alla fine? 🔥👑');
                                        setBotType('BOT_LEADERBOARD');
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-300 hover:text-cyan-300 hover:bg-white/10 transition"
                                >
                                    🚨 Annuncio Sorpasso
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBotTitle('💀 STRAGE NEL SURVIVAL!');
                                        setBotContent('Le partite di questo weekend hanno fatto una strage: pioggia di eliminati nel Survival! Rimangono solo i veri veterani in gara. RIP per i caduti 🪦');
                                        setBotType('BOT_ALERT');
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-300 hover:text-cyan-300 hover:bg-white/10 transition"
                                >
                                    💀 Strage Survival
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setBotTitle('🤡 CUCCHIAIO DI LEGNO DELLA SETTIMANA');
                                        setBotContent('Abbiamo il vincitore del prestigioso premio "Gufata Suprema": punteggio minimo storico questa giornata! Un applauso per il coraggio 👏🍿');
                                        setBotType('BOT_ALERT');
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-300 hover:text-cyan-300 hover:bg-white/10 transition"
                                >
                                    🤡 Cucchiaio di Legno
                                </button>
                            </div>
                        </div>

                        {/* Input fields */}
                        <div className="space-y-4 max-w-2xl">
                            <div>
                                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">Titolo del Bollettino</label>
                                <input
                                    type="text"
                                    value={botTitle}
                                    onChange={(e) => setBotTitle(e.target.value)}
                                    placeholder="Es: ATTACCO DEI GUFI SULLA SERIE A!"
                                    className="w-full mt-1 bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-white font-black text-sm outline-none focus:border-cyan-400"
                                />
                            </div>

                            <div>
                                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">Testo del Messaggio</label>
                                <textarea
                                    rows={4}
                                    value={botContent}
                                    onChange={(e) => setBotContent(e.target.value)}
                                    placeholder="Scrivi qui il commento a caldo, la presa in giro o l'annuncio del Bot..."
                                    className="w-full mt-1 bg-black/60 border border-white/10 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-cyan-400"
                                />
                            </div>

                            <button
                                type="button"
                                disabled={isPostingBot || !botContent.trim()}
                                onClick={async () => {
                                    setIsPostingBot(true);
                                    try {
                                        const res = await communityFeedService.createBotPost(botTitle, botContent, botType);
                                        if (res.success) {
                                            toast.success('Messaggio FannyBot pubblicato in Curva! 🤖🔥');
                                            setBotTitle('');
                                            setBotContent('');
                                        } else {
                                            toast.error('Errore durante la pubblicazione');
                                        }
                                    } finally {
                                        setIsPostingBot(false);
                                    }
                                }}
                                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-yellow-400 text-black font-black uppercase tracking-widest text-xs hover:scale-105 active:scale-95 transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] disabled:opacity-50 flex items-center gap-2"
                            >
                                <Sparkles size={16} />
                                {isPostingBot ? 'Pubblicazione in corso...' : 'Lancia come FannyBot in Curva'}
                            </button>
                        </div>
                    </div>
                ) : activeTab === 'LEGA' ? (
                    <div className="bg-transparent rounded-[30px] p-4 md:p-10 border-2 border-[#5d8aa8]/20 relative overflow-hidden">
                        <FBLegaAdminPanel />
                    </div>
                ) : (
                    <div className="bg-transparent rounded-[30px] p-4 md:p-10 border-2 border-white/10 relative overflow-hidden">
                        <SurvivalAdminPanel />
                    </div>
                )}
            </div>
            {/* Status Footer */}
            <div className="fixed bottom-0 left-0 right-0 bg-[#0a0a0a]/90 backdrop-blur-md p-4 z-50 flex items-center justify-center gap-6 border-t border-white/10">
                <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-[#dfff00] shadow-[0_0_10px_#dfff00]"></span>
                    <span className="text-[#dfff00] text-[10px] font-black uppercase tracking-[0.3em] opacity-80">System Online</span>
                </div>
                <div className="w-px h-4 bg-white/10 hidden md:block"></div>
                <span className="hidden md:block text-gray-600 text-[9px] font-black uppercase tracking-[0.2em]">Secure Admin Connection</span>
            </div>
        </div>
    );
};
