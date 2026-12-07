const calendarioPagos = (() => {
  const dayMs = 86400000;
  const newTerms = Object.freeze([3,4,5]);
  const supportedTerms = [2,...newTerms];
  const monthDenominator = 377580; // Mínimo común múltiplo de 28, 29, 30 y 31.
  const iso = millis => new Date(millis).toISOString().slice(0, 10);
  const date = (year, month, day) => Date.UTC(year, month, day);
  const localDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone:"America/El_Salvador", year:"numeric", month:"2-digit", day:"2-digit"
  });
  const dollars = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD"});
  const isrRate = 5;

  function dividend(grossCents) {
    const withheldCents = Math.round(grossCents * isrRate / 100);
    return {grossCents, withheldCents, netCents:grossCents - withheldCents};
  }

  function parse(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const millis = Date.parse(value);
    return Number.isFinite(millis) && iso(millis) === value ? millis : NaN;
  }

  function maturityDate(start, years) {
    const year = start.getUTCFullYear() + years;
    const month = start.getUTCMonth();
    const lastDay = new Date(date(year, month + 1, 0)).getUTCDate();
    return date(year, month, Math.min(start.getUTCDate(), lastDay));
  }

  function schedule(shares, startValue, years) {
    const start = parse(startValue);
    if (!Number.isFinite(start) || !Number.isInteger(shares) || shares < 1 || shares > 500 || !supportedTerms.includes(years)) {
      return [];
    }
    const startDate = new Date(start);
    const year = startDate.getUTCFullYear();
    const month = startDate.getUTCMonth();
    const maturity = maturityDate(startDate, years);
    const lastMonth = new Date(maturity - dayMs);
    const monthCount = (lastMonth.getUTCFullYear() - year) * 12 + lastMonth.getUTCMonth() - month + 1;
    const periods = new Map();
    for (let i = 0; i < monthCount; i++) {
      const first = date(year, month + i, 1);
      const next = date(year, month + i + 1, 1);
      const monthDays = (next - first) / dayMs;
      const activeDays = (Math.min(maturity, next) - Math.max(start, first)) / dayMs;
      const current = new Date(first);
      const currentYear = current.getUTCFullYear();
      const quarter = Math.floor(current.getUTCMonth() / 3) + 1;
      const id = `${currentYear}-T${quarter}`;
      if (!periods.has(id)) {
        periods.set(id, {id, units:0, cut:iso(date(currentYear, quarter * 3, 0)),
          from:iso(date(currentYear, quarter * 3, 1)), to:iso(date(currentYear, quarter * 3, 10))});
      }
      periods.get(id).units += activeDays * (monthDenominator / monthDays);
    }
    return [...periods.values()].map(({units, ...period}) => ({
      ...period,
      cents:Math.round(shares * 1500 * units / monthDenominator)
    }));
  }

  function ledger(investor) {
    return schedule(Number(investor.shares), investor.sub, Number(investor.term) || 3).map((period, index) => {
      const oldKey = "T" + (index + 1);
      const historical = index < 4 && (investor.t?.[oldKey] || investor.pagos?.[oldKey]);
      const payment = investor.pagos?.[period.id];
      const paid = !!(investor.t?.[period.id] || payment || historical);
      const recordedCents = payment?.cents ?? (historical ? Number(investor.shares) * 4500 : period.cents);
      const breakdown = !paid ? dividend(period.cents) : {
        grossCents:recordedCents,
        withheldCents:payment?.withheldCents ?? null,
        netCents:payment?.netCents ?? recordedCents
      };
      return {
        ...period, oldKey, historical:!!historical, paid, payment:payment || (historical ? investor.pagos?.[oldKey] : null),
        ...breakdown
      };
    });
  }

  return {
    newTerms, schedule, ledger, dividend, isrRate, validDate:value=>Number.isFinite(parse(value)),
    firstMonth(startValue) {
      const start = parse(startValue);
      if (!Number.isFinite(start)) return null;
      const first = new Date(start);
      const total = new Date(date(first.getUTCFullYear(), first.getUTCMonth()+1, 0)).getUTCDate();
      return {days:total-first.getUTCDate()+1,total};
    },
    maturity(value, years) {
      const start = parse(value);
      return Number.isFinite(start) && supportedTerms.includes(years) ? iso(maturityDate(new Date(start), years)) : "";
    },
    today:()=>localDate.format(new Date()), amount:cents=>dollars.format(cents / 100)
  };
})();
