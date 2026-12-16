import { todayKey } from "./logic.js";
function schedule(text, now) {
  const dates = [
    ...text.matchAll(
      /今天|明天|後天|下(?:週|周|星期)[一二三四五六日天]|(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/g,
    ),
  ];
  if (dates.length !== 1) return {};
  const [{ 0: word, index }] = dates;
  const date = new Date(now);
  if (word.includes("-")) {
    date.setTime(new Date(word + "T00:00:00").getTime());
    if (todayKey(date) !== word) return {};
  } else {
    const offset = word.startsWith("下")
      ? 7 -
        ((date.getDay() + 6) % 7) +
        "一二三四五六日".indexOf(word.at(-1).replace("天", "日"))
      : ["今天", "明天", "後天"].indexOf(word);
    date.setDate(date.getDate() + offset);
  }
  const day = { targetDate: todayKey(date) };
  const time = text
    .slice(index + word.length)
    .match(
      /^\s*(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2}|十[一二]?|[一二兩三四五六七八九])(?:[：:](\d\d)|點(?:(半)|(\d{1,2})分?)?)(?![\d:：])/,
    );
  if (!time) return day;
  const [, period, raw, min, half, other] = time;
  let hour = Number(
    raw
      .replace(/^十$/, "10")
      .replace(/^十一$/, "11")
      .replace(/^十二$/, "12")
      .replace("兩", "二")
      .replace(/[一二三四五六七八九]/, (s) =>
        "〇一二三四五六七八九".indexOf(s),
      ),
  );
  const minute = Number(min || other || (half ? 30 : 0));
  if (minute > 59 || hour > 23 || (period && (hour > 12 || hour === 0)))
    return day;
  if (period) hour = (hour % 12) + (/中午|下午|晚上/.test(period) ? 12 : 0);
  date.setHours(hour, minute, 0, 0);
  return date.getTime() > now ? { ...day, remindAt: date.getTime() } : day;
}
export function quickFields(text, projects, now) {
  const content = text.replace(/https?:\/\/\S+/gi, " ");
  const fields = schedule(content, now);
  if (
    /回覆|聯絡|通知|開會|溝通|寄信|打電話|找\s*\S{1,20}\s*(?:確認|討論|聊)/.test(
      content,
    )
  )
    fields.kind = "溝通";
  const tags = new Set();
  for (const [, name] of content.matchAll(/(?:^|[\s，、])#([\p{L}\d_-]+)/gu)) {
    const project = projects.find(
      (p) => p.toLowerCase() === name.toLowerCase(),
    );
    if (project && (!fields.project || fields.project === project))
      fields.project = project;
    else if (!/^\d+$/.test(name)) tags.add(name);
  }
  if (tags.size) fields.tags = [...tags];
  return fields;
}
