import { supabase } from '../supabaseClient';
import type { Matchday } from '../types';

export type Sign = '1' | 'X' | '2';

export interface MatchConsensus {
    index: number;
    home: string;
    away: string;
    counts: Record<Sign, number>;
    percentages: Record<Sign, number>;
    recommendedSign: Sign;
    doubleChance: '1X' | 'X2' | '12';
    confidence: number;
    tier: 'LOCK' | 'LEAN' | 'SPLIT';
}

export interface ConsensusSlipData {
    matchdayId: number;
    totalSlips: number;
    matches: MatchConsensus[];
}

export const consensusSlipService = {
    async getConsensusSlip(matchday: Matchday | null): Promise<ConsensusSlipData | null> {
        if (!matchday || !matchday.matches || matchday.matches.length === 0) {
            return null;
        }

        // Select predictions only (anonymous crowd aggregation, no user identifiers)
        const { data, error } = await supabase
            .from('fb_league_picks')
            .select('predictions')
            .eq('matchday_id', matchday.id);

        if (error) {
            console.warn('[consensusSlipService] Error loading league picks:', error);
            return null;
        }

        const validSlips = (data || [])
            .map(r => r.predictions as string[] | null)
            .filter((p): p is string[] => Array.isArray(p) && p.length > 0);

        const totalSlips = validSlips.length;

        const matchLimit = Math.min(10, matchday.matches.length);
        const matches: MatchConsensus[] = [];

        for (let i = 0; i < matchLimit; i++) {
            const m = matchday.matches[i];
            const counts: Record<Sign, number> = { '1': 0, 'X': 0, '2': 0 };

            for (const slip of validSlips) {
                const pick = slip[i];
                if (pick === '1' || pick === 'X' || pick === '2') {
                    counts[pick]++;
                }
            }

            const sum = counts['1'] + counts['X'] + counts['2'];
            const pct = (sign: Sign) => (sum > 0 ? Math.round((counts[sign] / sum) * 100) : 0);

            const percentages: Record<Sign, number> = {
                '1': pct('1'),
                'X': pct('X'),
                '2': pct('2')
            };

            const sorted = (['1', 'X', '2'] as Sign[]).sort((a, b) => counts[b] - counts[a]);
            const topSign = sorted[0];
            const secondSign = sorted[1];
            const confidence = percentages[topSign];
            const gap = confidence - percentages[secondSign];

            const pair = [topSign, secondSign].sort().join('');
            const doubleChance: '1X' | 'X2' | '12' =
                pair === '1X' ? '1X' : pair === '2X' ? 'X2' : '12';

            const tier: 'LOCK' | 'LEAN' | 'SPLIT' =
                confidence >= 65 ? 'LOCK' : gap >= 15 && confidence >= 45 ? 'LEAN' : 'SPLIT';

            matches.push({
                index: i,
                home: m.home,
                away: m.away,
                counts,
                percentages,
                recommendedSign: topSign,
                doubleChance,
                confidence,
                tier
            });
        }

        return {
            matchdayId: matchday.id,
            totalSlips,
            matches
        };
    },

    formatSlipForCopy(data: ConsensusSlipData): string {
        const lines: string[] = [
            `🎲 *BOLLETTA DELLA COMITIVA · ROUND ${data.matchdayId}*`,
            `📊 Media anonima di ${data.totalSlips} schedine Fanta 1X2`,
            `━━━━━━━━━━━━━━━━━━━━━`
        ];

        data.matches.forEach(m => {
            const tip = m.tier === 'SPLIT' ? `${m.recommendedSign} (o ${m.doubleChance})` : m.recommendedSign;
            lines.push(`${m.index + 1}. ${m.home} - ${m.away}: *${tip}* (${m.confidence}%)`);
        });

        lines.push(`━━━━━━━━━━━━━━━━━━━━━`);
        lines.push(`⚠️ Pronostico statistico per giocate esterne · FannyBet`);
        return lines.join('\n');
    }
};
