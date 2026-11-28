import { supabase } from '../supabaseClient';
import { commonService } from './commonService';
import type { Matchday } from '../types';

export interface BestSlipData {
    username: string;
    score: number;
    totalMatches: number;
    predictions: string[];
    matches: { home: string; away: string }[];
    results: (string | null)[];
    roundId: number;
}

export const adminShareService = {
    /**
     * Retrieve the top-performing prediction slip for a matchday
     */
    async getBestSlip(matchdayId?: number): Promise<BestSlipData | null> {
        try {
            // 1. Get Matchday details
            let md: Matchday | null = null;
            if (matchdayId) {
                md = await commonService.getMatchdayById(matchdayId);
            } else {
                // Get latest archived or active matchday
                const { data } = await supabase
                    .from('matchdays')
                    .select('*')
                    .order('id', { ascending: false })
                    .limit(1)
                    .single();
                if (data) {
                    md = {
                        id: data.id,
                        matches: data.matches || [],
                        results: data.results || [],
                        status: data.status,
                        deadline: data.deadline,
                        superJackpot: data.super_jackpot || 0,
                        currentPot: data.current_pot || 0,
                        rolloverPot: data.rollover_pot || 0,
                        betsLocked: data.bets_locked
                    };
                }
            }

            if (!md || !md.matches || md.matches.length === 0) return null;

            // 2. Query fb_league_picks first (main mode with points_earned)
            const { data: leaguePicks } = await supabase
                .from('fb_league_picks')
                .select('user_id, predictions, points_earned')
                .eq('matchday_id', md.id)
                .not('points_earned', 'is', null)
                .order('points_earned', { ascending: false })
                .limit(1);

            let bestUserId = '';
            let bestScore = 0;
            let bestPredictions: string[] = [];

            if (leaguePicks && leaguePicks.length > 0 && leaguePicks[0].points_earned !== null) {
                bestUserId = leaguePicks[0].user_id;
                bestScore = leaguePicks[0].points_earned;
                bestPredictions = leaguePicks[0].predictions || [];
            } else {
                // Fallback: check bets table
                const { data: bets } = await supabase
                    .from('bets')
                    .select('user_id, predictions, username')
                    .eq('matchday_id', md.id);

                if (!bets || bets.length === 0) return null;

                let maxScore = -1;
                let topBet = bets[0];

                for (const b of bets) {
                    let score = 0;
                    (md.results || []).forEach((res, i) => {
                        if (res && b.predictions && b.predictions[i] === res) {
                            score++;
                        }
                    });
                    if (score > maxScore) {
                        maxScore = score;
                        topBet = b;
                    }
                }

                bestUserId = topBet.user_id;
                bestScore = Math.max(0, maxScore);
                bestPredictions = topBet.predictions || [];
            }

            // 3. Get username from profiles
            let username = 'Campione';
            if (bestUserId) {
                const { data: prof } = await supabase
                    .from('profiles')
                    .select('username')
                    .eq('id', bestUserId)
                    .single();
                if (prof?.username) username = prof.username;
            }

            return {
                username,
                score: bestScore,
                totalMatches: Math.min(10, md.matches.length),
                predictions: bestPredictions,
                matches: md.matches.slice(0, 10).map(m => ({ home: m.home, away: m.away })),
                results: md.results.slice(0, 10),
                roundId: md.id
            };
        } catch (err) {
            console.error('[adminShareService] getBestSlip error:', err);
            return null;
        }
    },

    /**
     * Formats the WhatsApp/Telegram sharing text
     */
    formatShareText(data: BestSlipData): string {
        const lines: string[] = [];

        lines.push(`👑 *FANNYBET · MVP ROUND ${data.roundId}* 👑`);
        lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
        lines.push(`🏆 *Vincitore di Giornata:* @${data.username}`);
        lines.push(`🔥 *Punteggio:* ${data.score} / ${data.totalMatches} PT`);
        lines.push(``);
        lines.push(`📊 *LA SCHEDINA DEL CAMPIONE:*`);

        data.matches.forEach((m, idx) => {
            const pred = data.predictions[idx] || '-';
            const res = data.results[idx];
            const isCorrect = res && pred === res;
            const statusIcon = isCorrect ? '✅' : res ? '❌' : '⏳';
            lines.push(`${idx + 1}. ${m.home} - ${m.away}: *${pred}* ${statusIcon}`);
        });

        lines.push(``);
        lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
        lines.push(`Chi oserà sfidare il Re al prossimo round? 🍿⚔️`);
        lines.push(`👉 *Piazza la tua schedina su FannyBet!*`);

        return lines.join('\n');
    },

    /**
     * Share directly via Web Share API or copy to Clipboard
     */
    async shareBestSlip(matchdayId?: number): Promise<{ success: boolean; method: 'native' | 'clipboard'; error?: string }> {
        try {
            const slip = await this.getBestSlip(matchdayId);
            if (!slip) {
                return { success: false, method: 'clipboard', error: 'Nessun pronostico registrato per questa giornata.' };
            }

            const text = this.formatShareText(slip);

            if (typeof navigator !== 'undefined' && navigator.share) {
                try {
                    await navigator.share({
                        title: `👑 MVP FannyBet - Round ${slip.roundId}`,
                        text: text
                    });
                    return { success: true, method: 'native' };
                } catch (shareErr: any) {
                    // If user cancelled the share dialog, treat as handled
                    if (shareErr.name === 'AbortError') {
                        return { success: true, method: 'native' };
                    }
                    // If native share fails, fallback to clipboard
                }
            }

            // Clipboard fallback
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                await navigator.clipboard.writeText(text);
                return { success: true, method: 'clipboard' };
            }

            return { success: false, method: 'clipboard', error: 'Funzionalità di condivisione non supportata dal browser.' };
        } catch (err: any) {
            return { success: false, method: 'clipboard', error: err.message };
        }
    }
};
