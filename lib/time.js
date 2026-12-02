// 한국 시간 기준 날짜(YYYY-MM-DD)
export const kstDay = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
