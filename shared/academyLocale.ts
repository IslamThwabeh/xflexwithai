/** Academy business defaults. Use these for new customer messages and emails. */
export const ACADEMY_COUNTRY_AR = 'فلسطين';
export const ACADEMY_COUNTRY_EN = 'Palestine';
// Ramallah / West Bank: IANA rules include Palestine's seasonal clock changes.
export const ACADEMY_TIME_ZONE = 'Asia/Hebron';
export const ACADEMY_TIME_LABEL_AR = `بتوقيت ${ACADEMY_COUNTRY_AR}`;
export const ACADEMY_TIME_LABEL_EN = `${ACADEMY_COUNTRY_EN} time`;

/** Calendar-month boundary in academy local time, returned as stored UTC. */
export function academyMonthStart(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:ACADEMY_TIME_ZONE,year:'numeric',month:'numeric'}).formatToParts(now);
  const year=Number(parts.find(part=>part.type==='year')?.value);
  const month=Number(parts.find(part=>part.type==='month')?.value)-1;
  const firstNoon=new Date(Date.UTC(year,month,1,12));
  const offset=new Intl.DateTimeFormat('en-US',{timeZone:ACADEMY_TIME_ZONE,timeZoneName:'longOffset'}).formatToParts(firstNoon)
    .find(part=>part.type==='timeZoneName')?.value.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!offset) throw new Error('Cannot resolve academy month offset');
  const minutes=(Number(offset[2])*60+Number(offset[3]))*(offset[1]==='+'?1:-1);
  return new Date(Date.UTC(year,month,1)-minutes*60_000);
}

export function formatAcademyDateTime(value: string | Date, language: 'ar' | 'en') {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-PS' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: ACADEMY_TIME_ZONE,
  }).format(new Date(value));
}
