import { Solar, HolidayUtil } from 'lunar-typescript';
import { formatDateKey } from './date';

export interface LunarDayInfo {
  lunarDayText: string;
  lunarFullText: string;
  ganZhiYear: string;
  ganZhiDay: string;
  zodiac: string;
  jieQi: string | null;
  festival: string | null;
  /** Primary short label to show under the solar date number */
  displayLabel: string;
  isHighlightLabel: boolean;
  /** 'rest' = 法定节假日(休), 'work' = 调休补班(班), null = normal */
  holidayType: 'rest' | 'work' | null;
  holidayName: string | null;
}

const cache = new Map<string, LunarDayInfo>();

export function getLunarInfo(date: Date): LunarDayInfo {
  const key = formatDateKey(date);
  const cached = cache.get(key);
  if (cached) return cached;

  const solar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const lunar = solar.getLunar();

  const solarFestivals = solar.getFestivals();
  const lunarFestivals = lunar.getFestivals();
  const jieQi = lunar.getJieQi() || null;

  const festival = lunarFestivals[0] || solarFestivals[0] || null;
  const lunarDayText =
    lunar.getDay() === 1 ? `${lunar.getMonthInChinese()}月` : lunar.getDayInChinese();

  let displayLabel = lunarDayText;
  let isHighlightLabel = false;

  if (festival) {
    displayLabel = festival.length > 4 ? festival.slice(0, 4) : festival;
    isHighlightLabel = true;
  } else if (jieQi) {
    displayLabel = jieQi;
    isHighlightLabel = true;
  }

  let holidayType: 'rest' | 'work' | null = null;
  let holidayName: string | null = null;
  try {
    const holiday = HolidayUtil.getHoliday(
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate()
    );
    if (holiday) {
      holidayType = holiday.isWork() ? 'work' : 'rest';
      holidayName = holiday.getName();
    }
  } catch {
    // HolidayUtil may not have data for far future years
  }

  const info: LunarDayInfo = {
    lunarDayText,
    lunarFullText: `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    ganZhiYear: `${lunar.getYearInGanZhi()}${lunar.getYearShengXiao()}年`,
    ganZhiDay: `${lunar.getMonthInGanZhi()}月 ${lunar.getDayInGanZhi()}日`,
    zodiac: lunar.getYearShengXiao(),
    jieQi,
    festival,
    displayLabel,
    isHighlightLabel,
    holidayType,
    holidayName,
  };

  cache.set(key, info);
  return info;
}
