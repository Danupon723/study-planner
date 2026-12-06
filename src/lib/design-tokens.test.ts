import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSE_COLORS, COURSE_SURFACES, courseStyle, courseTones } from "@/lib/colors";
import { contrast } from "@/lib/color-contrast";
import { parseThemePref, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "@/lib/theme";

const css = readFileSync("src/app/globals.css", "utf8").replace(/\r\n/g, "\n");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, `ไม่พบ ${selector}`).toBeGreaterThan(-1);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)) out[m[1]] = m[2];
  return out;
}

const themes = {
  light: block(':root,\n[data-theme="light"]'),
  dark: block('[data-theme="dark"] {'),
} as const;

const AA = 4.5;
const NON_TEXT = 3;

describe.each(["light", "dark"] as const)("token contrast: ธีม%s", (name) => {
  const t = themes[name];
  const ratio = (fg: string, bg: string) => contrast(t[fg], t[bg]);

  it("ข้อความหลัก/รองบนพื้นทุกชั้น >= 4.5:1", () => {
    for (const fg of ["ink", "ink-2", "ink-3"]) {
      for (const bg of ["bg", "surface", "sunken"]) {
        expect(ratio(fg, bg), `${fg} บน ${bg}`).toBeGreaterThanOrEqual(AA);
      }
    }
    expect(ratio("ink-2", "sunken-2")).toBeGreaterThanOrEqual(AA);
    expect(ratio("ink", "sunken-2")).toBeGreaterThanOrEqual(AA);
  });

  it("สีหลัก: ลิงก์/ตัวอักษรบนปุ่ม/ป้ายอ่อน >= 4.5:1", () => {
    for (const bg of ["bg", "surface", "primary-soft"]) {
      expect(ratio("primary", bg), `primary บน ${bg}`).toBeGreaterThanOrEqual(AA);
    }
    expect(ratio("on-primary", "primary")).toBeGreaterThanOrEqual(AA);
    expect(ratio("on-primary", "primary-hover")).toBeGreaterThanOrEqual(AA);
    expect(ratio("primary-soft-ink", "primary-soft")).toBeGreaterThanOrEqual(AA);
  });

  it("สีสถานะ: ข้อความบนพื้นอ่อน/การ์ด >= 4.5:1 และสีเข้มเป็นเส้น/ไอคอน >= 3:1", () => {
    for (const s of ["success", "warning", "danger", "info"]) {
      expect(ratio(`${s}-ink`, `${s}-soft`), `${s}-ink บน ${s}-soft`).toBeGreaterThanOrEqual(AA);
      expect(ratio(`${s}-ink`, "surface"), `${s}-ink บน surface`).toBeGreaterThanOrEqual(AA);
      expect(ratio(s, "surface"), `${s} บน surface`).toBeGreaterThanOrEqual(NON_TEXT);
    }
    expect(ratio("on-danger", "danger")).toBeGreaterThanOrEqual(AA);
    expect(ratio("on-danger", "danger-hover")).toBeGreaterThanOrEqual(AA);
    expect(ratio("mark-ink", "mark")).toBeGreaterThanOrEqual(AA);
  });

  it("ขอบช่องกรอกและวงโฟกัส >= 3:1 (WCAG 1.4.11)", () => {
    expect(ratio("line-strong", "surface")).toBeGreaterThanOrEqual(NON_TEXT);
    expect(ratio("focus", "bg")).toBeGreaterThanOrEqual(NON_TEXT);
    expect(ratio("focus", "surface")).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe("สีประจำวิชา", () => {
  it("พื้นที่ใช้คำนวณตรงกับ token จริงใน globals.css", () => {
    expect(COURSE_SURFACES.light).toEqual({ surface: themes.light.surface, bg: themes.light.bg });
    expect(COURSE_SURFACES.dark).toEqual({ surface: themes.dark.surface, bg: themes.dark.bg });
  });

  it.each([...COURSE_COLORS.map((c) => c.value), null, "not-a-color"])("%s อ่านได้ทั้งสองธีม (AA)", (color) => {
    const tones = courseTones(color);
    for (const theme of ["light", "dark"] as const) {
      const { surface, bg } = COURSE_SURFACES[theme];
      const tone = tones[theme];
      expect(contrast(tone.solid, surface), `${theme} solid/surface`).toBeGreaterThanOrEqual(NON_TEXT);
      expect(contrast(tone.solid, bg), `${theme} solid/bg`).toBeGreaterThanOrEqual(NON_TEXT);
      expect(contrast(tone.ink, tone.soft), `${theme} ink/soft`).toBeGreaterThanOrEqual(AA);
      expect(contrast(tone.ink, surface), `${theme} ink/surface`).toBeGreaterThanOrEqual(AA);
    }
  });

  it("courseStyle ให้ตัวแปร CSS ครบทั้งสองธีม และไม่เชื่อสีที่ไม่อยู่ในรายการ", () => {
    const style = courseStyle("<script>") as Record<string, string>;
    for (const key of ["--cl-solid", "--cl-soft", "--cl-ink", "--cd-solid", "--cd-soft", "--cd-ink"]) {
      expect(style[key]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("สคริปต์ธีมก่อน hydrate", () => {
  function run(opts: { stored?: string | null; storageThrows?: boolean; systemDark?: boolean; matchMediaThrows?: boolean }) {
    const attrs: Record<string, string> = {};
    const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
    const localStorage = {
      getItem: (key: string) => {
        if (opts.storageThrows) throw new Error("blocked");
        expect(key).toBe(THEME_STORAGE_KEY);
        return opts.stored ?? null;
      },
    };
    const window = {
      matchMedia: () => {
        if (opts.matchMediaThrows) throw new Error("unsupported");
        return { matches: opts.systemDark === true };
      },
    };
    new Function("document", "localStorage", "window", THEME_INIT_SCRIPT)(document, localStorage, window);
    return attrs;
  }

  it("ใช้ค่าที่เก็บไว้ก่อน แล้วจึงตามระบบ", () => {
    expect(run({ stored: "dark" })).toEqual({ "data-theme": "dark", "data-theme-pref": "dark" });
    expect(run({ stored: "light", systemDark: true })).toEqual({ "data-theme": "light", "data-theme-pref": "light" });
    expect(run({ stored: null, systemDark: true })).toEqual({ "data-theme": "dark", "data-theme-pref": "system" });
    expect(run({ stored: "weird", systemDark: false })).toEqual({ "data-theme": "light", "data-theme-pref": "system" });
  });

  it("localStorage/matchMedia ใช้ไม่ได้ก็ไม่พัง (ตามระบบ หรือสว่าง)", () => {
    expect(run({ storageThrows: true, systemDark: true })["data-theme"]).toBe("dark");
    expect(run({ storageThrows: true, matchMediaThrows: true })["data-theme"]).toBe("light");
  });

  it("parseThemePref รับเฉพาะ light/dark", () => {
    expect(parseThemePref("dark")).toBe("dark");
    expect(parseThemePref("light")).toBe("light");
    expect(parseThemePref("<x>")).toBe("system");
    expect(parseThemePref(null)).toBe("system");
  });
});
