// Сегодняшняя дата в Астане (UTC+5) в виде ГГГГ-ММ-ДД
export const astanaNow = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
