// 通知判定ロジック（純粋関数・テスト用に分離）

// JST の今日を 'YYYY-MM-DD' で返す
export function todayJst(now = new Date()) {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function daysBetween(fromYmd, toYmd) {
  return Math.round((Date.parse(toYmd) - Date.parse(fromYmd)) / 86400000);
}

// 交換日 nextDate に対して今日送るべき通知を返す。送らない日は null
export function buildMessage(nextDate, today) {
  if (!nextDate) return null;
  const days = daysBetween(today, nextDate);
  if (days === 1) {
    return { title: '明日はコンタクト交換日', body: '明日が交換日です。新しいレンズの準備を。' };
  }
  if (days === 0) {
    return { title: '今日はコンタクト交換日', body: '今日が交換日です。交換したらアプリで記録してください。' };
  }
  if (days < 0) {
    return {
      title: `コンタクト交換日を${-days}日過ぎています`,
      body: '交換したらアプリで記録してください。記録するまで毎日通知します。',
    };
  }
  return null;
}
