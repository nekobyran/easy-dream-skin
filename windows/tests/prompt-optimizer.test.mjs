import assert from "node:assert/strict";
import {cleanOptimizerOutput, PROMPT_OPTIMIZER_INSTRUCTIONS} from "../scripts/local-runtime-bridge.mjs";

assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /专业的提示词编辑/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /只输出最终提示词正文/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /不得出现“主人”“猫猫酱”/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /强制性表述/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /逐项编号/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /可观察的验收结果/);
assert.match(PROMPT_OPTIMIZER_INSTRUCTIONS, /待确认/);
assert.equal(cleanOptimizerOutput("保留原接口。\n- 处理空输入。\n8、待确认 是否兼容旧版？"),
  "1. 保留原接口。\n2. 处理空输入。\n3. 待确认 是否兼容旧版？");
assert.equal(cleanOptimizerOutput("3.5 秒内完成。"), "1. 3.5 秒内完成。");
assert.equal(cleanOptimizerOutput("复现下列输入\n```txt\n42. 保留原文\n```"),
  "1. 复现下列输入\n```txt\n42. 保留原文\n```");
assert.equal(cleanOptimizerOutput("主人", { partial: true }), "");
assert.equal(cleanOptimizerOutput("主程序必须保留接口参数。", { partial: true }), "主程序必须保留接口参数。");
assert.equal(cleanOptimizerOutput("好的，主人❤️\n\n以下是优化后的提示词：\n1. 必须保留接口参数。"),
  "1. 必须保留接口参数。");
assert.equal(cleanOptimizerOutput("```markdown\n1. 保留接口参数。\n2. 不要修改代码。\n```"),
  "1. 保留接口参数。\n2. 不要修改代码。");
assert.equal(cleanOptimizerOutput("以下是优化后的提示词：\n```markdown\n1. 必须保留接口参数。\n```"),
  "1. 必须保留接口参数。");
assert.equal(cleanOptimizerOutput("1. 必须保留接口参数，不得遗漏。"), "1. 必须保留接口参数，不得遗漏。");
