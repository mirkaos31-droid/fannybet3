import { supabase } from '../supabaseClient';
import { commonService } from './commonService';
import type { Matchday } from '../types';

export interface BestSlipData {
    username: string;
    score: number;
    correctCount: number;
    totalMatches: number;
    predictions: string[];
    matches: { home: string; away: string }[];
    results: (string | null)[];
    roundId: number;
    leagueName?: string;
}

const computeSlipScore = (
    predictions: string[],
    results: (string | null)[],
    rules: Record<string, unknown> | null,
    jollyIdx?: number | null,
    secretIdx?: number | null
): { score: number; correctCount: number } => {
    let score = 0;
    let correctCount = 0;
    let currentStreak = 0;
    let hasStrike = false;

    const total = Math.min(10, results.length);
    for (let i = 0; i < total; i++) {
        const res = results[i];
        const pred = predictions[i];
        if (res && pred && pred === res) {
            correctCount++;
            currentStreak++;
            if (currentStreak >= 3) hasStrike = true;

            const ruleVal = rules && res in rules ? Number(rules[res]) : NaN;
            const basePts = !isNaN(ruleVal) ? ruleVal : 1;
            score += secretIdx === i ? basePts * 2 : basePts;

            if (jollyIdx !== null && jollyIdx !== undefined && jollyIdx === i) {
                score += 2;
            }
        } else {
            currentStreak = 0;
        }
    }

    if (hasStrike) score += 3;
    if (correctCount === 10) score += 10;

    return { score, correctCount };
};

export const adminShareService = {
    /**
     * Retrieve the top-performing prediction slip for a matchday (or latest played matchday with picks)
     */
    async getBestSlip(matchdayId?: number, leagueId?: number): Promise<BestSlipData | null> {
        try {
            // Helper to fetch picks for a specific matchdayId
            const fetchPicksForMatchday = async (targetMdId: number) => {
                let query = supabase
                    .from('fb_league_picks')
                    .select('league_id, user_id, predictions, points_earned, secret_match_index')
                    .eq('matchday_id', targetMdId);
                if (leagueId) {
                    query = query.eq('league_id', leagueId);
                }
                const { data, error } = await query;
                if (error) {
                    console.warn('[adminShareService] fb_league_picks query error:', error);
                    return [];
                }
                return data || [];
            };

            // 1. Resolve target matchday
            let md: Matchday | null = matchdayId
                ? await commonService.getMatchdayById(matchdayId)
                : await commonService.getMatchday();

            let leaguePicks = md ? await fetchPicksForMatchday(md.id) : [];

            // Check if current matchday has no picks OR has 0 results entered while a previous round has picks + results
            const mdHasResults = Boolean(md?.results?.some(r => r !== null && r !== ''));

            if (!md || leaguePicks.length === 0 || !mdHasResults) {
                // Find the most recent matchday_ids that actually have picks in fb_league_picks
                let recentQuery = supabase
                    .from('fb_league_picks')
                    .select('matchday_id')
                    .order('matchday_id', { ascending: false })
                    .limit(30);
                if (leagueId) {
                    recentQuery = recentQuery.eq('league_id', leagueId);
                }
                const { data: recentPickRows } = await recentQuery;

                const candidateMdIds = Array.from(
                    new Set((recentPickRows || []).map(r => r.matchday_id).filter(Boolean))
                );

                for (const candId of candidateMdIds) {
                    const candMd = await commonService.getMatchdayById(candId);
                    if (!candMd || !candMd.matches?.length) continue;
                    const candHasResults = candMd.results?.some(r => r !== null && r !== '');
                    // Prefer a matchday that already has results; otherwise fall back to first with picks
                    if (candHasResults || leaguePicks.length === 0) {
                        md = candMd;
                        leaguePicks = await fetchPicksForMatchday(candMd.id);
                        if (candHasResults) break;
                    }
                }
            }

            if (!md || !md.matches || md.matches.length === 0) return null;

            let bestUserId = '';
            let bestScore = -1;
            let bestCorrectCount = 0;
            let bestPredictions: string[] = [];
            let bestLeagueName: string | undefined;

            if (leaguePicks.length > 0) {
                // Fetch league names & scoring rules once
                const uniqueLeagueIds = Array.from(new Set(leaguePicks.map(p => p.league_id).filter(Boolean)));
                const leagueMap: Record<number, { name: string; scoring_rules: Record<string, unknown> | null }> = {};
                if (uniqueLeagueIds.length > 0) {
                    const { data: leaguesData } = await supabase
                        .from('fb_leagues')
                        .select('id, name, scoring_rules')
                        .in('id', uniqueLeagueIds);
                    (leaguesData || []).forEach(l => {
                        leagueMap[l.id] = { name: l.name, scoring_rules: l.scoring_rules };
                    });
                }

                for (const pick of leaguePicks) {
                    const preds = (pick.predictions || []) as string[];
                    const rules = leagueMap[pick.league_id]?.scoring_rules || null;
                    const computed = computeSlipScore(
                        preds,
                        md.results || [],
                        rules,
                        md.jollyMatchIndex,
                        pick.secret_match_index
                    );
                    const score =
                        pick.points_earned !== null && pick.points_earned !== undefined
                            ? Number(pick.points_earned)
                            : computed.score;

                    if (
                        score > bestScore ||
                        (score === bestScore && computed.correctCount > bestCorrectCount)
                    ) {
                        bestScore = score;
                        bestCorrectCount = computed.correctCount;
                        bestUserId = pick.user_id;
                        bestPredictions = preds;
                        bestLeagueName = leagueMap[pick.league_id]?.name;
                    }
                }
            } else {
                // Legacy fallback: check bets table
                const { data: bets } = await supabase
                    .from('bets')
                    .select('user_id, predictions, username')
                    .eq('matchday_id', md.id);

                if (!bets || bets.length === 0) return null;

                let topBet = bets[0];
                for (const b of bets) {
                    let score = 0;
                    (md.results || []).forEach((res, i) => {
                        if (res && b.predictions && b.predictions[i] === res) {
                            score++;
                        }
                    });
                    if (score > bestScore) {
                        bestScore = score;
                        bestCorrectCount = score;
                        topBet = b;
                    }
                }

                bestUserId = topBet.user_id;
                bestPredictions = topBet.predictions || [];
            }

            if (!bestUserId && bestPredictions.length === 0) return null;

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
                score: Math.max(0, bestScore),
                correctCount: bestCorrectCount,
                totalMatches: Math.min(10, md.matches.length),
                predictions: bestPredictions,
                matches: md.matches.slice(0, 10).map(m => ({ home: m.home, away: m.away })),
                results: (md.results || []).slice(0, 10),
                roundId: md.id,
                leagueName: bestLeagueName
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
        if (data.leagueName) {
            lines.push(`🏟️ *Lega:* ${data.leagueName}`);
        }
        lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
        lines.push(`🏆 *Vincitore di Giornata:* @${data.username}`);
        lines.push(`🔥 *Punteggio:* ${data.score} PT (${data.correctCount}/${data.totalMatches} esatti)`);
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
    async shareBestSlip(
        matchdayId?: number,
        leagueId?: number
    ): Promise<{ success: boolean; method: 'native' | 'clipboard'; error?: string }> {
        try {
            const slip = await this.getBestSlip(matchdayId, leagueId);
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
                } catch (shareErr: unknown) {
                    const err = shareErr as { name?: string };
                    if (err?.name === 'AbortError') {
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
        } catch (err: unknown) {
            const e = err as { message?: string };
            return { success: false, method: 'clipboard', error: e?.message || 'Errore condivisione' };
        }
    }
};
