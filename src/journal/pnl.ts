import { round, type Quality } from "../number.js";

export type JournalSide = "buy" | "sell";
export type JournalMode = "paper" | "live" | "backtest";

export type JournalNotes = {
  reason: string | null;
  review: string | null;
  tags: string[];
};

export type JournalEntry = {
  id: string;
  ticker: string;
  side: JournalSide;
  quantity: number;
  price: number | null;
  time: string;
  mode: JournalMode;
  status: "intent" | "filled" | "blocked" | "rejected" | "uncertain";
  signalId: string | null;
  whySummaryKo: string | null;
  strategy: string | null;
  orderId: string | null;
  fillPrice: number | null;
  fillQuantity: number | null;
  fillTime: string | null;
  notes: JournalNotes;
  /** Set for a backtest row when the forward close was measured. */
  exitPrice: number | null;
};

export type JournalRow = JournalEntry & {
  realizedPnl: number | null;
  unrealizedPnl: number | null;
  pnlQuality: Quality;
};

const emptyNotes = (): JournalNotes => ({ reason: null, review: null, tags: [] });

export function blankNotes(): JournalNotes {
  return emptyNotes();
}

/** FIFO match of filled buys and sells. Missing prices stay null and are not treated as zero. */
export function withPnl(entries: readonly JournalEntry[], marks: ReadonlyMap<string, number> = new Map()): JournalRow[] {
  const order = entries.map((entry, index) => ({ entry, index })).sort((left, right) => left.entry.time.localeCompare(right.entry.time));
  const lots = new Map<string, { index: number; price: number; quantity: number }[]>();
  const realized = new Map<number, { pnl: number | null; quality: Quality }>();
  const openQty = new Map<number, number>();
  for (const item of order) {
    const entry = item.entry;
    // 진입·청산가가 한 줄에 같이 있는 기록(과거검증, AI 렌즈 모의 거래). 매도 줄은 숏으로 본다.
    const direction = entry.side === "sell" ? -1 : 1;
    const backtestRealized = entry.price !== null && entry.exitPrice !== null && entry.price > 0
      ? round((entry.exitPrice - entry.price) * entry.quantity * direction, 4)
      : null;
    if (backtestRealized !== null) {
      realized.set(item.index, { pnl: backtestRealized, quality: "MEASURED" });
      continue;
    }
    const fillPrice = entry.fillPrice;
    const fillQty = entry.fillQuantity;
    if (entry.status !== "filled" || fillPrice === null || fillQty === null || !(fillQty > 0) || !(fillPrice > 0)) continue;
    const bookKey = `${entry.mode}:${entry.ticker}`;
    const book = lots.get(bookKey) ?? [];
    lots.set(bookKey, book);
    if (entry.side === "buy") {
      book.push({ index: item.index, price: fillPrice, quantity: fillQty });
      openQty.set(item.index, fillQty);
      continue;
    }
    let remaining = fillQty;
    let pnl = 0;
    let matched = 0;
    while (remaining > 0 && book.length) {
      const lot = book[0];
      if (!lot) break;
      const take = Math.min(remaining, lot.quantity);
      pnl += (fillPrice - lot.price) * take;
      matched += take;
      lot.quantity -= take;
      openQty.set(lot.index, lot.quantity);
      remaining -= take;
      if (lot.quantity <= 1e-9) book.shift();
    }
    realized.set(item.index, { pnl: matched ? round(pnl, 4) : null, quality: matched === 0 ? "UNMEASURED" : remaining > 0 ? "PARTIAL" : "MEASURED" });
  }
  return entries.map((entry, index) => {
    const done = realized.get(index);
    const leftover = openQty.get(index) ?? 0;
    const mark = marks.get(entry.ticker);
    const cost = entry.fillPrice;
    const unrealized = leftover > 0 && mark !== undefined && cost !== null && cost > 0 ? round((mark - cost) * leftover, 4) : null;
    return {
      ...entry,
      realizedPnl: done?.pnl ?? null,
      unrealizedPnl: unrealized,
      pnlQuality: done?.quality ?? (unrealized === null ? "UNMEASURED" : "MEASURED"),
    };
  });
}

export function journalStats(rows: readonly JournalRow[]) {
  const closed = rows.filter((row) => row.exitPrice === null && row.side === "sell" && row.realizedPnl !== null && row.pnlQuality === "MEASURED");
  const roundTrips = rows.filter((row) => row.exitPrice !== null && row.realizedPnl !== null);
  const sample = [...closed, ...roundTrips];
  const byStrategy = new Map<string, JournalRow[]>();
  for (const row of sample) {
    const key = row.strategy ?? "unspecified";
    byStrategy.set(key, [...(byStrategy.get(key) ?? []), row]);
  }
  return {
    definition: "A win is a measured closing sell, or a row with both entry and exit price (backtest or AI lens paper trade), whose realized PnL is above zero. Open intents without a fill are excluded.",
    count: sample.length,
    wins: sample.filter((row) => (row.realizedPnl ?? 0) > 0).length,
    winRate: sample.length ? round(sample.filter((row) => (row.realizedPnl ?? 0) > 0).length / sample.length, 4) : null,
    avgPnl: sample.length ? round(sample.reduce((sum, row) => sum + (row.realizedPnl ?? 0), 0) / sample.length, 4) : null,
    byStrategy: [...byStrategy.entries()].map(([strategy, group]) => ({
      strategy,
      count: group.length,
      winRate: round(group.filter((row) => (row.realizedPnl ?? 0) > 0).length / group.length, 4),
      avgPnl: round(group.reduce((sum, row) => sum + (row.realizedPnl ?? 0), 0) / group.length, 4),
    })),
    orderPlaced: false as const,
  };
}
