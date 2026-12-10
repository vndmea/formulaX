/**
 * 颜色值语法（批次三第二包，glm 派单裁定 1——KaTeX parseColorGroup 同口径）。
 *
 * 接受：
 *  - `#rgb`（3 位）、`#rgba`（4 位）、`#rrggbb`（6 位）、`#rrggbbaa`（8 位）十六进制；
 *  - 裸 6 位十六进制（xcolor HTML 模型）——存储时规范为 `#rrggbb`（唯一规范化项）；
 *  - 命名色 `[a-z]+`（大小写不敏感；不校验 CSS 词表，未知命名色为渲染限制非诊断）。
 * 非法字符串 → invalid-color 诊断（位置 = 颜色参数）。
 *
 * 保拼写（裁定 2）：颜色串原样保留（大小写、4/8 位带 alpha 形、命名色拼写），
 * 裸 6 位规范除外（仅补 `#` 前缀，十六进制位大小写保留）。
 */

export type ColorParseResult = { ok: true; color: string } | { ok: false };

const HEX_3 = /^#[0-9a-fA-F]{3}$/;
const HEX_4 = /^#[0-9a-fA-F]{4}$/;
const HEX_6 = /^#[0-9a-fA-F]{6}$/;
const HEX_8 = /^#[0-9a-fA-F]{8}$/;
const BARE_6 = /^[0-9a-fA-F]{6}$/;
const NAMED = /^[A-Za-z]+$/;

export function parseColorValue(raw: string): ColorParseResult {
  // 保拼写：颜色串原样校验（不加 trim）——KaTeX parseColorGroup 的锚定整串正则
  // 不接受首尾空白；唯一规范化是裸 6 位补 `#`。含空白的串（如 ` red `）非法。
  const value = raw;
  if (HEX_3.test(value) || HEX_4.test(value) || HEX_6.test(value) || HEX_8.test(value)) {
    // `#` 前缀形式原样保留（含大小写与 alpha 形）。
    return { ok: true, color: value };
  }
  if (BARE_6.test(value)) {
    // 裸 6 位十六进制：补 `#` 前缀规范为 #rrggbb（唯一规范化；位大小写保留）。
    return { ok: true, color: '#' + value };
  }
  if (NAMED.test(value)) {
    // 命名色：大小写不敏感，原拼写保留；不校验 CSS 词表。
    return { ok: true, color: value };
  }
  return { ok: false };
}