// Campaign progress, medals and best scores.
const KEY = 'moon-axis-aaa-progress';
const blank = () => ({ best: [0, 0, 0, 0, 0, 0, 0], medal: ['', '', '', '', '', '', ''], total: 0, campaign: null });

let data = blank();
try { data = { ...data, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* fresh start */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ } };
export const MEDALS = ['', 'BRONZE', 'SILVER', 'GOLD', 'ACE'];

export default {
  best: (i) => data.best[i] || 0,
  medal: (i) => data.medal[i] || '',
  get total() { return data.total; },
  get campaign() { return data.campaign; },
  saveCampaign(c) {
    data.campaign = c;
    save();
  },
  record(i, score, medal) {
    const isBest = score > (data.best[i] || 0);
    if (isBest) data.best[i] = score;
    if (MEDALS.indexOf(medal) > MEDALS.indexOf(data.medal[i])) data.medal[i] = medal;
    save();
    return isBest;
  },
  recordTotal(t) {
    const b = t > data.total;
    if (b) data.total = t;
    save();
    return b;
  },
};
