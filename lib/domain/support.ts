/** Prazo de resposta do suporte em horas úteis (seg a sex, 9h às 18h). */

export const BUSINESS_START = 9;
export const BUSINESS_END = 18;

export const isBusinessDay = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;

/** Leva a data para o próximo instante em horário comercial */
export function nextBusinessMoment(from: Date): Date {
  const d = new Date(from);
  for (let i = 0; i < 14; i++) {
    if (isBusinessDay(d)) {
      if (d.getHours() < BUSINESS_START) {
        d.setHours(BUSINESS_START, 0, 0, 0);
        return d;
      }
      if (d.getHours() < BUSINESS_END) return d;
    }
    d.setDate(d.getDate() + 1);
    d.setHours(BUSINESS_START, 0, 0, 0);
  }
  return d;
}

/** Soma horas úteis: aberto sexta 17h com 2h úteis → segunda 10h */
export function addBusinessHours(from: Date, hours: number): Date {
  let d = nextBusinessMoment(from);
  let left = hours * 60;
  while (left > 0) {
    const end = new Date(d);
    end.setHours(BUSINESS_END, 0, 0, 0);
    const avail = (end.getTime() - d.getTime()) / 60000;
    if (left <= avail) return new Date(d.getTime() + left * 60000);
    left -= avail;
    d = nextBusinessMoment(new Date(end.getTime() + 60000));
  }
  return d;
}

/** Minutos úteis que faltam até o prazo (0 = estourou) */
export function businessMinutesLeft(now: Date, due: Date): number {
  if (now >= due) return 0;
  let d = nextBusinessMoment(now);
  let total = 0;
  while (d < due) {
    const end = new Date(d);
    end.setHours(BUSINESS_END, 0, 0, 0);
    const stop = end < due ? end : due;
    total += Math.max(0, (stop.getTime() - d.getTime()) / 60000);
    if (stop === due) break;
    d = nextBusinessMoment(new Date(end.getTime() + 60000));
  }
  return Math.round(total);
}

export const isBusinessHour = (d: Date) => isBusinessDay(d) && d.getHours() >= BUSINESS_START && d.getHours() < BUSINESS_END;
